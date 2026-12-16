const DB_NAME = 'plataforma_holding_offline_v1';
const DB_VERSION = 1;
const CACHE_STORE = 'api_cache';
const QUEUE_STORE = 'offline_queue';

export interface OfflineQueueItem {
  id: string;
  path: string;
  method: string;
  bodyText: string | null;
  orgHeader: string | null;
  createdAt: number;
  lastError?: string;
}

export interface OfflineSyncState {
  online: boolean;
  pendingCount: number;
  syncing: boolean;
  lastSyncedAt: number | null;
  lastSyncError: string | null;
}

interface CacheRecord {
  cacheKey: string;
  data: unknown;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openOfflineDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB indisponível.'));
  }
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          db.createObjectStore(CACHE_STORE, { keyPath: 'cacheKey' });
        }
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          db.createObjectStore(QUEUE_STORE, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Erro ao abrir IndexedDB.'));
    });
  }
  return dbPromise;
}

export async function getCachedResponse<T>(cacheKey: string): Promise<T | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(CACHE_STORE, 'readonly');
      const req = tx.objectStore(CACHE_STORE).get(cacheKey);
      req.onsuccess = () => {
        const rec = req.result as CacheRecord | undefined;
        resolve(rec ? (rec.data as T) : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function setCachedResponse(cacheKey: string, data: unknown): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(CACHE_STORE, 'readwrite');
      const record: CacheRecord = { cacheKey, data, updatedAt: Date.now() };
      tx.objectStore(CACHE_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cache write failures
  }
}

async function listQueuedMutations(): Promise<OfflineQueueItem[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise<OfflineQueueItem[]>((resolve) => {
      const tx = db.transaction(QUEUE_STORE, 'readonly');
      const req = tx.objectStore(QUEUE_STORE).getAll();
      req.onsuccess = () => {
        const items = (req.result as OfflineQueueItem[]) ?? [];
        items.sort((a, b) => a.createdAt - b.createdAt);
        resolve(items);
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

async function putQueuedMutation(item: OfflineQueueItem): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    tx.objectStore(QUEUE_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Erro ao guardar na fila offline.'));
  });
}

async function removeQueuedMutation(id: string): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve) => {
    const tx = db.transaction(QUEUE_STORE, 'readwrite');
    tx.objectStore(QUEUE_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

// ============================================================================
// Estado reactivo de conectividade e sincronização
// ============================================================================

let syncState: OfflineSyncState = {
  online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  pendingCount: 0,
  syncing: false,
  lastSyncedAt: null,
  lastSyncError: null,
};

const listeners = new Set<(state: OfflineSyncState) => void>();
let syncInFlight: Promise<{ synced: number; failed: number }> | null = null;
let onSyncedCallback: (() => void) | null = null;

function emitState(patch: Partial<OfflineSyncState>): void {
  syncState = { ...syncState, ...patch };
  listeners.forEach((fn) => fn(syncState));
}

export function getOfflineSyncState(): OfflineSyncState {
  return syncState;
}

export function subscribeOfflineSync(listener: (state: OfflineSyncState) => void): () => void {
  listeners.add(listener);
  listener(syncState);
  return () => {
    listeners.delete(listener);
  };
}

export async function refreshOfflineQueueCount(): Promise<number> {
  const items = await listQueuedMutations();
  emitState({ pendingCount: items.length });
  return items.length;
}

export async function enqueueOfflineMutation(input: {
  path: string;
  method: string;
  bodyText: string | null;
  orgHeader: string | null;
}): Promise<OfflineQueueItem> {
  const item: OfflineQueueItem = {
    id:
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    path: input.path,
    method: input.method,
    bodyText: input.bodyText,
    orgHeader: input.orgHeader,
    createdAt: Date.now(),
  };
  await putQueuedMutation(item);
  await refreshOfflineQueueCount();
  return item;
}

export async function syncOfflineQueue(): Promise<{ synced: number; failed: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    emitState({ online: false });
    return { synced: 0, failed: 0 };
  }
  if (syncInFlight) {
    return syncInFlight;
  }

  syncInFlight = (async () => {
    const items = await listQueuedMutations();
    if (items.length === 0) {
      emitState({ pendingCount: 0, syncing: false, lastSyncError: null });
      return { synced: 0, failed: 0 };
    }

    emitState({ syncing: true, lastSyncError: null, pendingCount: items.length });
    let synced = 0;
    let failed = 0;
    let firstError: string | null = null;

    for (const item of items) {
      try {
        const headers = new Headers();
        headers.set('Content-Type', 'application/json');
        if (item.orgHeader) {
          headers.set('X-Organization-ID', item.orgHeader);
        }

        const response = await fetch(`/api${item.path}`, {
          method: item.method,
          headers,
          body: item.bodyText ?? undefined,
          credentials: 'include',
        });

        if (response.ok) {
          await removeQueuedMutation(item.id);
          synced += 1;
        } else if (response.status >= 400 && response.status < 500 && response.status !== 401) {
          // Erro de validação/regra no servidor: remove para não bloquear a fila infinitamente e regista aviso
          let errMsg = `Erro ${response.status} em ${item.path}`;
          try {
            const payload = (await response.json()) as { message?: string | string[] };
            if (Array.isArray(payload.message)) errMsg = payload.message.join(', ');
            else if (typeof payload.message === 'string') errMsg = payload.message;
          } catch {
            // ignore parse
          }
          firstError = firstError ?? errMsg;
          await removeQueuedMutation(item.id);
          failed += 1;
        } else {
          // 5xx ou 401: mantém na fila para nova tentativa
          firstError = firstError ?? `Servidor indisponível (${response.status}).`;
          failed += 1;
          break;
        }
      } catch {
        emitState({ online: false });
        failed += 1;
        break;
      }
    }

    const remaining = await refreshOfflineQueueCount();
    emitState({
      syncing: false,
      pendingCount: remaining,
      lastSyncedAt: synced > 0 ? Date.now() : syncState.lastSyncedAt,
      lastSyncError: firstError,
    });

    if (synced > 0 && onSyncedCallback) {
      onSyncedCallback();
    }

    return { synced, failed };
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
}

export function initOfflineSyncListeners(onSynced?: () => void): () => void {
  onSyncedCallback = onSynced ?? null;
  void refreshOfflineQueueCount().then((count) => {
    if (count > 0 && typeof navigator !== 'undefined' && navigator.onLine) {
      void syncOfflineQueue();
    }
  });

  const handleOnline = (): void => {
    emitState({ online: true });
    void syncOfflineQueue();
  };

  const handleOffline = (): void => {
    emitState({ online: false });
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}
