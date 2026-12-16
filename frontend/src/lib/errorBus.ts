import { apiFetch } from './api';

export type AppErrorKind =
  | 'OFFLINE_NO_CACHE'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'SERVER_ERROR'
  | 'UNEXPECTED';

export interface AppErrorPayload {
  kind: AppErrorKind;
  title?: string;
  message?: string;
  statusCode?: number;
}

type ErrorListener = (error: AppErrorPayload | null) => void;

let currentError: AppErrorPayload | null = null;
const listeners = new Set<ErrorListener>();

export function reportFatalError(error: AppErrorPayload): void {
  currentError = error;
  listeners.forEach((fn) => fn(currentError));
}

export function clearFatalError(): void {
  currentError = null;
  listeners.forEach((fn) => fn(null));
}

export function subscribeFatalError(listener: ErrorListener): () => void {
  listeners.add(listener);
  listener(currentError);
  return () => {
    listeners.delete(listener);
  };
}

let handlersInstalled = false;

export function installGlobalErrorHandlers(): void {
  if (handlersInstalled || typeof window === 'undefined') return;
  handlersInstalled = true;

  window.addEventListener('error', (event) => {
    const msg = event.message || 'Erro de execução no navegador';
    const stack =
      event.error instanceof Error
        ? event.error.stack
        : `${event.filename}:${event.lineno}:${event.colno}`;
    if (navigator.onLine) {
      void apiFetch('/system/errors/report', {
        method: 'POST',
        body: JSON.stringify({
          message: msg.slice(0, 900),
          stackTrace: stack ? String(stack).slice(0, 3800) : undefined,
          path: window.location.pathname + window.location.search,
          statusCode: 0,
        }),
      }).catch(() => {
        // silencioso
      });
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const msg =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Promessa rejeitada sem tratamento';
    const stack = reason instanceof Error ? reason.stack : undefined;
    if (navigator.onLine && !msg.includes('Sem ligação à internet')) {
      void apiFetch('/system/errors/report', {
        method: 'POST',
        body: JSON.stringify({
          message: msg.slice(0, 900),
          stackTrace: stack ? stack.slice(0, 3800) : undefined,
          path: window.location.pathname + window.location.search,
          statusCode: 0,
        }),
      }).catch(() => {
        // silencioso
      });
    }
  });
}
