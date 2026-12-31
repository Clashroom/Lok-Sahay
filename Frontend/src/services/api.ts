import { API_BASE_URL, ENABLE_BACKEND_API } from '../config/siteConfig';

export class ApiError extends Error {
  status: number;
  code?: string;
  retryable?: boolean;

  constructor(status: number, message: string, options?: { code?: string; retryable?: boolean }) {
    super(message);
    this.status = status;
    this.code = options?.code;
    this.retryable = options?.retryable;
  }
}

export function isTransientNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (error instanceof TypeError) return true;
  if (typeof DOMException !== 'undefined' && error instanceof DOMException) {
    return error.name === 'TimeoutError' || error.name === 'AbortError';
  }
  if (error instanceof ApiError) {
    return error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500;
  }
  return false;
}

export async function api<T>(path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  if (!ENABLE_BACKEND_API) throw new Error('Backend disabled in preview mode');
  const normalizedPath = path.replace(/^\/+/, '');
  const response = await fetch(`${API_BASE_URL}/${normalizedPath}`, {
    method, credentials: 'same-origin', cache: 'no-store',
    signal: AbortSignal.timeout(normalizedPath === 'officer/road-check' ? 135000 : 30000),
    ...(body instanceof FormData ? { body } : body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.data) {
    if (response.status === 401 && !path.includes('otp/') && path !== 'auth/login') {
      window.dispatchEvent(new Event('session-expired'));
    }
    throw new ApiError(
      response.status,
      payload?.error?.message ?? 'Backend unavailable. Please retry.',
      {
        code: typeof payload?.error?.code === 'string' ? payload.error.code : undefined,
        retryable: typeof payload?.error?.retryable === 'boolean' ? payload.error.retryable : undefined,
      },
    );
  }
  return payload.data as T;
}
