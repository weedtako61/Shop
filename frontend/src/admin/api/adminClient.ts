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
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${API_URL}/admin/session`, {
      method: 'GET',
      headers: { 'X-Admin-Key': key },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      const payload = await parsePayload(response);
      const error = typeof payload === 'object' && payload !== null ? payload as ErrorPayload : {};
      throw new AdminApiError(response.status, error, Number(response.headers.get('Retry-After') ?? 0));
    }
  } catch (error) {
    if (error instanceof AdminApiError) throw error;
    throw new AdminApiError(0, { detail: controller.signal.aborted ? 'Время проверки ключа истекло' : 'Не удалось связаться с сервером', code: controller.signal.aborted ? 'TIMEOUT' : 'NETWORK_ERROR' });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function downloadAdminCsv(path: string): Promise<Blob> {
  const key = getAdminKey();
  if (!key) throw new AdminApiError(401, { detail: 'Сессия завершена', code: 'ADMIN_FORBIDDEN' });
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${API_URL}${path}`, {
      headers: { 'X-Admin-Key': key },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) {
      const payload = await parsePayload(response);
      const error = typeof payload === 'object' && payload !== null ? payload as ErrorPayload : {};
      if (response.status === 403) notifyUnauthorized();
      throw new AdminApiError(response.status, error, Number(response.headers.get('Retry-After') ?? 0));
    }
    return await response.blob();
  } catch (error) {
    if (error instanceof AdminApiError) throw error;
    throw new AdminApiError(0, { detail: controller.signal.aborted ? 'Время экспорта истекло' : 'Не удалось скачать файл', code: controller.signal.aborted ? 'TIMEOUT' : 'NETWORK_ERROR' });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function uploadAdminImage(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<{ image_url: string }> {
  const key = getAdminKey();
  if (!key) throw new AdminApiError(401, { detail: 'Сессия завершена', code: 'ADMIN_FORBIDDEN' });
  return new Promise((resolve, reject) => {
    const body = new FormData();
    body.append('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}/admin/uploads`);
    xhr.setRequestHeader('X-Admin-Key', key);
    xhr.timeout = 15_000;
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    });
    xhr.addEventListener('load', () => {
      let payload: unknown;
      try { payload = JSON.parse(xhr.responseText) as unknown; } catch { payload = {}; }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(payload as { image_url: string });
        return;
      }
      const error = typeof payload === 'object' && payload !== null ? payload as ErrorPayload : {};
      if (xhr.status === 403) notifyUnauthorized();
      reject(new AdminApiError(xhr.status, error, Number(xhr.getResponseHeader('Retry-After') ?? 0)));
    });
    xhr.addEventListener('error', () => reject(new AdminApiError(0, { detail: 'Не удалось загрузить изображение', code: 'NETWORK_ERROR' })));
    xhr.addEventListener('timeout', () => reject(new AdminApiError(0, { detail: 'Превышено время загрузки изображения', code: 'TIMEOUT' })));
    xhr.send(body);
  });
}
