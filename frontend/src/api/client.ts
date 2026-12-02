import type { ApiErrorPayload } from './types';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1';

export function resolveAssetUrl(path: string): string {
  try {
    return new URL(path, new URL(API_URL).origin).toString();
  } catch {
    return path;
  }
}

function safeStorageGet(key: string): string | null {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function safeStorageSet(key: string, value: string): void {
  try { window.localStorage.setItem(key, value); } catch { /* storage may be disabled */ }
}
function fallbackUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const random = Math.floor(Math.random() * 16);
    return (character === 'x' ? random : (random & 3) | 8).toString(16);
  });
}
export function getSessionId(): string {
  const stored = safeStorageGet('autofit_session_id');
  if (stored) return stored;
  const created = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : fallbackUuid();
  safeStorageSet('autofit_session_id', created);
  return created;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly items: ApiErrorPayload['items'];

  constructor(status: number, payload: Partial<ApiErrorPayload>) {
    super(payload.detail ?? 'Не удалось выполнить запрос');
    this.name = 'ApiError';
    this.status = status;
    this.code = payload.code ?? 'NETWORK_ERROR';
    this.items = payload.items;
  }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  headers.set('X-Session-ID', getSessionId());
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const run = async (): Promise<T> => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    const external = init.signal;
    const abort = (): void => controller.abort();
    external?.addEventListener('abort', abort, { once: true });
    if (external?.aborted) controller.abort();
    try {
      const response = await fetch(`${API_URL}${path}`, { ...init, headers, signal: controller.signal });
      const data: unknown = response.status === 204 ? undefined : await response.json();
      if (!response.ok) {
        const payload = typeof data === 'object' && data !== null ? data as Partial<ApiErrorPayload> : {};
        throw new ApiError(response.status, payload);
      }
      return data as T;
    } finally {
      window.clearTimeout(timeout);
      external?.removeEventListener('abort', abort);
    }
  };
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (method === 'GET' && !init.signal?.aborted) {
      try { return await run(); } catch (retryError) {
        if (retryError instanceof ApiError) throw retryError;
      }
    }
    if (init.signal?.aborted) throw new ApiError(0, { detail: 'Запрос отменён', code: 'ABORTED' });
    throw new ApiError(0, { detail: 'Нет соединения с сервером. Проверьте подключение к интернету.', code: 'NETWORK_ERROR' });
  }
}
