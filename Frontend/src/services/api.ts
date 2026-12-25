import { ENABLE_BACKEND_API } from '../config/siteConfig';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  if (!ENABLE_BACKEND_API) throw new Error('Backend disabled in preview mode');
  const response = await fetch('/api/' + path, {
    method, credentials: 'same-origin', cache: 'no-store',
    signal: AbortSignal.timeout(30000),
    ...(body instanceof FormData ? { body } : body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.data) {
    if (response.status === 401 && !path.includes('otp/') && path !== 'auth/login') {
      window.dispatchEvent(new Event('session-expired'));
    }
    throw new ApiError(response.status, payload?.error?.message ?? 'Backend unavailable. Please retry.');
  }
  return payload.data as T;
}
