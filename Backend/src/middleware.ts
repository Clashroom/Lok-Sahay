import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE_NAME, verifyAuthToken } from './lib/authJwt';

function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

function hasMismatchedOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;

  try {
    const originHost = new URL(origin).host;
    const requestHost = request.headers.get('x-forwarded-host')
      ?? request.headers.get('host')
      ?? request.nextUrl.host;
    return originHost !== requestHost;
  } catch {
    return true;
  }
}

export async function middleware(request: NextRequest) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && hasMismatchedOrigin(request)) {
    return errorResponse(403, 'ORIGIN_MISMATCH', 'Request origin is not allowed');
  }

  const pathname = request.nextUrl.pathname;
  const requiresAdmin = pathname.startsWith('/api/admin/');
  const requiresOfficer = requiresAdmin || pathname.startsWith('/api/officer/');
  if (!requiresOfficer) return NextResponse.next();

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return errorResponse(401, 'UNAUTHENTICATED', 'Sign-in is required');

  try {
    const user = await verifyAuthToken(token);
    if (requiresAdmin && user.role !== 'admin') {
      return errorResponse(403, 'FORBIDDEN', 'Administrator access is required');
    }
    if (requiresOfficer && user.role !== 'officer' && user.role !== 'admin') {
      return errorResponse(403, 'FORBIDDEN', 'Officer or administrator access is required');
    }

    const headers = new Headers(request.headers);
    headers.set('x-loksahay-user-id', user.id);
    headers.set('x-loksahay-user-role', user.role);
    headers.set('x-loksahay-department-id', user.department_id);
    return NextResponse.next({ request: { headers } });
  } catch {
    return errorResponse(401, 'INVALID_SESSION', 'Sign-in is required');
  }
}

export const config = {
  matcher: ['/api/:path*'],
};