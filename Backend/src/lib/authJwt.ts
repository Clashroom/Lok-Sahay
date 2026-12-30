import { SignJWT } from 'jose/jwt/sign';
import { jwtVerify } from 'jose/jwt/verify';
import type { JWTPayload } from 'jose';

export const AUTH_COOKIE_NAME = 'loksahay_session';
export const AUTH_TOKEN_TTL_SECONDS = 60 * 60;
export const CITIZEN_AUTH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

export type AuthRole = 'citizen' | 'officer' | 'admin' | 'postal_desk';

export interface AuthUser {
  id: string;
  display_name: string;
  role: AuthRole;
  department_id: string;
  staff_level?: number;
  phone_hash?: string;
}

interface AuthTokenPayload extends JWTPayload {
  role: AuthRole;
  department_id: string;
  display_name: string;
  staff_level?: number;
  phone_hash?: string;
}

export function getAuthSecret(): Uint8Array {
  const secret = process.env.AUTH_JWT_SECRET;
  if (!secret || secret.length < 32 || secret.startsWith('replace-with-')) {
    throw new Error('AUTH_JWT_SECRET must contain at least 32 characters');
  }
  return new TextEncoder().encode(secret);
}

export async function createAuthToken(
  user: AuthUser,
  ttlSeconds: number = AUTH_TOKEN_TTL_SECONDS,
): Promise<string> {
  return new SignJWT({
    role: user.role,
    department_id: user.department_id,
    display_name: user.display_name,
    ...(typeof user.staff_level === 'number' ? { staff_level: user.staff_level } : {}),
    phone_hash: user.phone_hash,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(getAuthSecret());
}

export async function verifyAuthToken(token: string): Promise<AuthUser> {
  const { payload } = await jwtVerify(token, getAuthSecret(), { algorithms: ['HS256'], requiredClaims: ['exp', 'iat', 'sub'] });
  const claims = payload as AuthTokenPayload;
  if (
    typeof claims.sub !== 'string'
    || (claims.role !== 'citizen' && claims.role !== 'officer' && claims.role !== 'admin' && claims.role !== 'postal_desk')
    || typeof claims.department_id !== 'string'
    || typeof claims.display_name !== 'string'
  ) {
    throw new Error('Invalid authentication token claims');
  }
  return {
    id: claims.sub,
    role: claims.role,
    department_id: claims.department_id,
    display_name: claims.display_name,
    staff_level: typeof claims.staff_level === 'number' ? claims.staff_level : undefined,
    phone_hash: typeof claims.phone_hash === 'string' ? claims.phone_hash : undefined,
  };
}
