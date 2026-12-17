import type { OrganizationCode } from '../types/common';
import {
  enqueueOfflineMutation,
  getCachedResponse,
  isDesktopApp,
  markNetworkOffline,
  markNetworkOnline,
  setCachedResponse,
} from './offlineSync';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

let activeOrganizationHeader: OrganizationCode | string | null = null;

export function setApiOrganizationHeader(orgIdOrCode: OrganizationCode | string | null): void {
  activeOrganizationHeader = orgIdOrCode;
}

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshAuthToken(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  allowRetry = true,
): Promise<T> {
  const headers = new Headers(init.headers);

  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (activeOrganizationHeader) {
    headers.set('X-Organization-ID', activeOrganizationHeader);
  }

  const desktop = isDesktopApp();
  const method = (init.method ?? 'GET').toUpperCase();
  const isGet = method === 'GET';
  const cacheableGet =
    !desktop &&
    isGet &&
    !path.startsWith('/auth/') &&
    !path.startsWith('/system/health') &&
    !path.startsWith('/system/backup');
  const queueableMutation =
    !desktop &&
    ['POST', 'PATCH', 'PUT', 'DELETE'].includes(method) &&
    !(init.body instanceof FormData) &&
    !path.startsWith('/auth/') &&
    !path.startsWith('/storage/') &&
    !path.startsWith('/system/factory-reset');

  const cacheKey = `${activeOrganizationHeader ?? 'GLOBAL'}:${path}`;

  if (!desktop && typeof navigator !== 'undefined' && !navigator.onLine) {
    markNetworkOffline();
    if (cacheableGet) {
      const cached = await getCachedResponse<T>(cacheKey);
      if (cached !== null) {
        return cached;
      }
      throw new ApiError('Sem ligação à internet e sem dados em cache para esta tela.', 503);
    }
    if (queueableMutation) {
      await enqueueOfflineMutation({
        path,
        method,
        bodyText: typeof init.body === 'string' ? init.body : null,
        orgHeader: activeOrganizationHeader,
      });
      return { offlineQueued: true } as T;
    }
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch (networkErr) {
    markNetworkOffline();
    if (cacheableGet) {
      const cached = await getCachedResponse<T>(cacheKey);
      if (cached !== null) {
        return cached;
      }
    }
    if (queueableMutation) {
      await enqueueOfflineMutation({
        path,
        method,
        bodyText: typeof init.body === 'string' ? init.body : null,
        orgHeader: activeOrganizationHeader,
      });
      return { offlineQueued: true } as T;
    }
    throw networkErr;
  }

  const holdingMode = response.headers.get('X-Holding-Mode');
  const pendingHeader = response.headers.get('X-Holding-Pending-Sync');
  const pendingCount = pendingHeader !== null ? Number.parseInt(pendingHeader, 10) : undefined;
  const validPending = Number.isFinite(pendingCount) ? pendingCount : undefined;

  if (holdingMode === 'offline-local') {
    markNetworkOffline(validPending);
  } else if (!desktop && (response.status === 502 || response.status === 503 || response.status === 504)) {
    markNetworkOffline();
    if (cacheableGet) {
      const cached = await getCachedResponse<T>(cacheKey);
      if (cached !== null) {
        return cached;
      }
    }
    if (queueableMutation) {
      await enqueueOfflineMutation({
        path,
        method,
        bodyText: typeof init.body === 'string' ? init.body : null,
        orgHeader: activeOrganizationHeader,
      });
      return { offlineQueued: true } as T;
    }
  } else if (response.ok) {
    markNetworkOnline(validPending);
  }

  if (
    response.status === 401 &&
    allowRetry &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/refresh') &&
    !path.startsWith('/auth/verify-2fa')
  ) {
    const refreshed = await tryRefreshAuthToken();
    if (refreshed) {
      return apiFetch<T>(path, init, false);
    }
  }

  if (!response.ok) {
    let message = 'Ocorreu um erro ao comunicar com o servidor.';
    try {
      const payload = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(payload.message)) {
        message = payload.message.join(', ');
      } else if (typeof payload.message === 'string') {
        message = payload.message;
      }
    } catch {
      // mantém mensagem padrão
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const data = (await response.json()) as T;
  if (cacheableGet) {
    void setCachedResponse(cacheKey, data);
  }
  return data;
}

function extractFilenameFromHeader(disposition: string | null): string | null {
  if (!disposition) return null;
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      return utf8Match[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  const asciiMatch = disposition.match(/filename=["']?([^"';\n]+)["']?/i);
  return asciiMatch?.[1] ? asciiMatch[1].trim() : null;
}

function buildFallbackDownloadName(normalizedPath: string, mimeType: string): string {
  const clean = normalizedPath.split('?')[0];
  const ext = mimeType.includes('spreadsheetml') || clean.includes('format=xlsx')
    ? 'xlsx'
    : mimeType.includes('pdf')
      ? 'pdf'
      : 'bin';
  const date = new Date().toISOString().slice(0, 10);

  if (clean.includes('/tuition/') && clean.endsWith('/invoice')) return `Fatura-Propina-${date}.${ext}`;
  if (clean.includes('/transactions/') && clean.endsWith('/receipt')) return `Recibo-Pagamento-${date}.${ext}`;
  if (clean.includes('/reports/daily')) return `Fecho-de-Caixa-Diario-${date}.${ext}`;
  if (clean.includes('/reports/monthly')) return `Relatorio-Tesouraria-Mensal-${date}.${ext}`;
  if (clean.includes('/reports/annual')) return `Relatorio-Tesouraria-Anual-${date}.${ext}`;
  if (clean.includes('/reports/')) return `Relatorio-Financeiro-${date}.${ext}`;
  if (clean.endsWith('/card')) return `Cartao-Estudante-${date}.${ext}`;
  if (clean.endsWith('/document')) return `Declaracao-Estudante-${date}.${ext}`;
  if (clean.endsWith('/payslip')) return `Recibo-Vencimento-${date}.${ext}`;
  return `Documento-Holding-${date}.${ext}`;
}

export async function downloadAuthenticatedFile(
  pathOrApiUrl: string,
  filename?: string,
): Promise<void> {
  const normalizedPath = pathOrApiUrl.startsWith('/api')
    ? pathOrApiUrl.slice(4)
    : pathOrApiUrl;

  const headers = new Headers();
  if (activeOrganizationHeader) {
    headers.set('X-Organization-ID', activeOrganizationHeader);
  }

  const response = await fetch(`/api${normalizedPath}`, {
    method: 'GET',
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let message = 'Não foi possível transferir o ficheiro.';
    try {
      const payload = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(payload.message)) {
        message = payload.message.join(', ');
      } else if (typeof payload.message === 'string') {
        message = payload.message;
      }
    } catch {
      // mantém mensagem padrão
    }
    throw new ApiError(message, response.status);
  }

  const blob = await response.blob();
  const serverFilename = extractFilenameFromHeader(response.headers.get('Content-Disposition'));
  const resolvedName =
    filename || serverFilename || buildFallbackDownloadName(normalizedPath, blob.type);

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = resolvedName;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

export async function uploadStorageFile(file: File, folder: string): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiFetch<{ url: string }>(
    `/storage/upload?folder=${encodeURIComponent(folder)}`,
    {
      method: 'POST',
      body: formData,
    },
  );
  return res.url;
}
