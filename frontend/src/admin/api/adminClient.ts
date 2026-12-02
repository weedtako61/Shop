import { getAdminKey, clearAdminKey } from './adminAuth';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1').replace(/\/$/, '');

interface ErrorPayload {
  detail?: string;
  code?: string;
  errors?: Array<{ field: string; message: string }> | null;
}

export class AdminApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errors: ErrorPayload['errors'];
  readonly retryAfter: number;

  constructor(status: number, payload: ErrorPayload, retryAfter = 0) {
    super(payload.detail ?? 'Не удалось выполнить запрос');
    this.name = 'AdminApiError';
    this.status = status;
    this.code = payload.code ?? 'NETWORK_ERROR';
    this.errors = payload.errors ?? null;
    this.retryAfter = retryAfter;
  }
}

function notifyUnauthorized(): void {
  clearAdminKey();
  window.dispatchEvent(new Event('autofit:admin-unauthorized'));
}

async function parsePayload(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('application/json')) return response.json();
  return response.text();
}

export async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = getAdminKey();
  if (!key) throw new AdminApiError(401, { detail: 'Сначала войдите в админ-панель', code: 'ADMIN_FORBIDDEN' });

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15_000);
  const headers = new Headers(init.headers);
  headers.set('X-Admin-Key', key);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const externalSignal = init.signal;
  const abortExternal = (): void => controller.abort();
  externalSignal?.addEventListener('abort', abortExternal, { once: true });
  if (externalSignal?.aborted) controller.abort();

  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
      cache: 'no-store',
    });
    const data = await parsePayload(response);
    if (!response.ok) {
      const payload = typeof data === 'object' && data !== null
        ? data as ErrorPayload
        : { detail: typeof data === 'string' ? data : undefined };
      if (response.status === 403) notifyUnauthorized();
      throw new AdminApiError(
        response.status,
        payload,
        Number(response.headers.get('Retry-After') ?? 0),
      );
    }
    return data as T;
  } catch (error) {
    if (error instanceof AdminApiError) throw error;
    if (controller.signal.aborted) {
      throw new AdminApiError(0, { detail: 'Время ожидания запроса истекло или запрос отменён', code: 'ABORTED' });
    }
    throw new AdminApiError(0, { detail: 'Не удалось связаться с сервером. Проверьте подключение.', code: 'NETWORK_ERROR' });
  } finally {
    window.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', abortExternal);
  }
}

export async function verifyAdminKey(key: string): Promise<void> {
  const response = await fetch(`${API_URL}/admin/session`, {
    method: 'GET',
    headers: { 'X-Admin-Key': key },
    cache: 'no-store',
  });
  if (!response.ok) {
    const payload = await parsePayload(response);
    const error = typeof payload === 'object' && payload !== null ? payload as ErrorPayload : {};
    throw new AdminApiError(response.status, error, Number(response.headers.get('Retry-After') ?? 0));
  }
}

export async function downloadAdminCsv(path: string): Promise<Blob> {
  const key = getAdminKey();
  if (!key) throw new AdminApiError(401, { detail: 'Сессия завершена', code: 'ADMIN_FORBIDDEN' });
  const response = await fetch(`${API_URL}${path}`, {
    headers: { 'X-Admin-Key': key },
    cache: 'no-store',
  });
  if (!response.ok) {
    const payload = await parsePayload(response);
    const error = typeof payload === 'object' && payload !== null ? payload as ErrorPayload : {};
    if (response.status === 403) notifyUnauthorized();
    throw new AdminApiError(response.status, error, Number(response.headers.get('Retry-After') ?? 0));
  }
  return response.blob();
}

export async function uploadAdminImage(file: File, signal?: AbortSignal): Promise<{ image_url: string }> {
  const body = new FormData();
  body.append('file', file);
  return adminRequest<{ image_url: string }>('/admin/uploads', { method: 'POST', body, signal });
}
