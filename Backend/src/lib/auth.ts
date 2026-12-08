import bcrypt from 'bcryptjs';
import { prisma } from './db';
import type { AuthRole, AuthUser } from './authJwt';

export {
  AUTH_COOKIE_NAME,
  AUTH_TOKEN_TTL_SECONDS,
  createAuthToken,
  verifyAuthToken,
} from './authJwt';
export type { AuthRole, AuthUser } from './authJwt';

const demoAccounts: Array<AuthUser & { password: string }> = [
  {
    id: 'OFF-NANDED-01',
    display_name: 'Er. S. Deshmukh (Duty Officer - Water Supply)',
    role: 'officer',
    department_id: 'D002',
    password: 'demo',
  },
  {
    id: 'PMC-JE-1042',
    display_name: 'Er. A. Kulkarni (Duty Officer - PWD)',
    role: 'officer',
    department_id: 'D001',
    password: 'demo',
  },
  {
    id: 'ADM-NANDED-01',
    display_name: 'District Grievance Nodal Admin',
    role: 'admin',
    department_id: 'D020',
    password: 'demo',
  },
];

export async function authenticateDemoAccount(id: string, password: string): Promise<AuthUser | null> {
  const demoEnabled = process.env.NODE_ENV !== 'production'
    && process.env.DEMO_AUTH_ENABLED !== 'false';
  if (!demoEnabled) return null;

  try {
    const account = await prisma.user.findUnique({
      where: { id: id.trim().toUpperCase() },
    });
    if (!account || !(await bcrypt.compare(password, account.passwordHash))) return null;

    return {
      id: account.id,
      display_name: account.displayName,
      role: account.role === 'ADMIN' ? 'admin' : 'officer',
      department_id: account.departmentId,
    };
  } catch (error) {
    if (process.env.DATABASE_OPTIONAL_DEMO !== 'true') throw error;

    const account = demoAccounts.find(
      (candidate) => candidate.id.toUpperCase() === id.trim().toUpperCase()
        && candidate.password === password,
    );
    if (!account) return null;
    const { password: _password, ...user } = account;
    return user;
  }
}
