import type { UserRole, UserSession } from '../types/domain';

const AUTH_SESSION_STORAGE_KEY = 'loksahay_auth_session_v1';

export interface PreviewAccount {
  id: string;
  passwordHint: string;
  display_name: string;
  role: Extract<UserRole, 'officer' | 'admin'>;
  department_id: string;
}

export const LOCAL_PREVIEW_ACCOUNTS: PreviewAccount[] = [
  {
    id: 'OFF-NANDED-01',
    passwordHint: 'demo',
    display_name: 'Er. S. Deshmukh (Duty Officer • Water Supply)',
    role: 'officer',
    department_id: 'D002',
  },
  {
    id: 'PMC-JE-1042',
    passwordHint: 'demo',
    display_name: 'Er. A. Kulkarni (Duty Officer • PWD)',
    role: 'officer',
    department_id: 'D001',
  },
  {
    id: 'ADM-NANDED-01',
    passwordHint: 'demo',
    display_name: 'District Grievance Nodal Admin',
    role: 'admin',
    department_id: 'D020',
  },
];

let memorySession: UserSession | null = null;
const listeners = new Set<(session: UserSession | null) => void>();

function readStoredSession(): UserSession | null {
  if (memorySession) {
    return memorySession;
  }
  try {
    const raw = sessionStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as UserSession;
    if (parsed && typeof parsed === 'object' && parsed.authenticated) {
      memorySession = parsed;
      return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeSession(next: UserSession | null): void {
  memorySession = next;
  try {
    if (next) {
      sessionStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(next));
    } else {
      sessionStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage write errors
  }
  for (const listener of listeners) {
    listener(next);
  }
}

export function getSession(): UserSession | null {
  return readStoredSession();
}

export function loginAsCitizen(ticketRef?: string, mobileOrLabel?: string): UserSession {
  const cleanTicket = ticketRef?.trim().toUpperCase() || undefined;
  const cleanLabel = mobileOrLabel?.trim() || cleanTicket || 'Citizen';
  const session: UserSession = {
    authenticated: true,
    role: 'citizen',
    user_id: cleanTicket || cleanLabel,
    display_name: cleanLabel,
    ticket_ref: cleanTicket,
    login_at: new Date().toISOString(),
    is_demo_session: true,
  };
  writeSession(session);
  return session;
}

export function loginAsOfficer(
  id: string,
  role: Extract<UserRole, 'officer' | 'admin'> = 'officer',
  departmentId?: string
): UserSession {
  const normalizedId = id.trim().toUpperCase() || 'OFF-NANDED-01';
  const matched = LOCAL_PREVIEW_ACCOUNTS.find(
    (acct) => acct.id.toUpperCase() === normalizedId
  );
  const resolvedRole = matched?.role ?? role;
  const session: UserSession = {
    authenticated: true,
    role: resolvedRole,
    user_id: matched?.id ?? normalizedId,
    display_name:
      matched?.display_name ??
      (resolvedRole === 'admin'
        ? `Admin (${normalizedId})`
        : `Duty Officer (${normalizedId})`),
    department_id: departmentId ?? matched?.department_id ?? 'D020',
    login_at: new Date().toISOString(),
    is_demo_session: true,
  };
  writeSession(session);
  return session;
}

export function logout(): void {
  writeSession(null);
}

export function subscribeSession(
  listener: (session: UserSession | null) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
