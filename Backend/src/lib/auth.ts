import bcrypt from 'bcryptjs';
import { prisma } from './db';
import type { AuthUser } from './authJwt';

export {
  AUTH_COOKIE_NAME,
  AUTH_TOKEN_TTL_SECONDS,
  createAuthToken,
  verifyAuthToken,
} from './authJwt';
export type { AuthRole, AuthUser } from './authJwt';

export async function authenticateDemoAccount(id: string, password: string): Promise<AuthUser | null> {
  const demoEnabled = process.env.NODE_ENV !== 'production'
    && process.env.DEMO_AUTH_ENABLED !== 'false';
  if (!demoEnabled) return null;

  const account = await prisma.user.findUnique({
    where: { id: id.trim().toUpperCase() },
  });
  if (!account || !(await bcrypt.compare(password, account.passwordHash))) return null;

  return {
    id: account.id,
    display_name: account.displayName,
    role: account.role === 'ADMIN' ? 'admin' : account.role === 'POSTAL_DESK' ? 'postal_desk' : 'officer',
    department_id: account.departmentId,
    staff_level: account.staffLevel,
  };
}
