import type { UserRole, UserSession } from '../types/domain';
import { ENABLE_BACKEND_API } from '../config/siteConfig';

const AUTH_SESSION_STORAGE_KEY = 'loksahay_auth_session_v1';

export interface PreviewAccount {
  id: string;
  passwordHint: string;
  display_name: string;
  role: Extract<UserRole, 'officer' | 'admin'>;
  department_id: string;
}

export interface CitizenPreviewAccount {
  id: string;
  aadhaar: string;
  mobile: string;
  mobileMasked: string;
  aadhaarMasked: string;
  area: string;
  taluka: string;
  district: string;
  otpHint: string;
  ticketRef: string;
  display_name: string;
}

export const CITIZEN_PREVIEW_ACCOUNTS: CitizenPreviewAccount[] = [
  {
    id: 'CIT-NANDED-01',
    aadhaar: '428190344812',
    mobile: '9876543210',
    mobileMasked: 'XXXXXX3210',
    aadhaarMasked: 'XXXX-XXXX-4812',
    area: 'Vazirabad',
    taluka: 'Nanded',
    district: 'Nanded',
    otpHint: '123456',
    ticketRef: 'LOK-2026-98124',
    display_name: 'Rajesh Patil',
  },
];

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
    const raw = localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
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
      localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(next));
    } else {
      localStorage.removeItem(AUTH_SESSION_STORAGE_KEY);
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

export function loginAsCitizen(
  ticketRef?: string,
  mobileOrLabel?: string,
  profile?: {
    mobile_masked?: string;
    aadhaar_masked?: string;
    address_line?: string;
  }
): UserSession {
  const cleanTicket = ticketRef?.trim().toUpperCase() || undefined;
  const cleanLabel = mobileOrLabel?.trim() || cleanTicket || 'Citizen';
  const session: UserSession = {
    authenticated: true,
    role: 'citizen',
    user_id: cleanTicket || cleanLabel,
    display_name: cleanLabel,
    ticket_ref: cleanTicket,
    mobile_masked: profile?.mobile_masked,
    aadhaar_masked: profile?.aadhaar_masked,
    address_line: profile?.address_line,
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

export async function syncBackendSession(): Promise<UserSession | null> {
  if (!ENABLE_BACKEND_API) {
    return readStoredSession();
  }
  try {
    const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
    if (!response.ok) {
      const current = readStoredSession();
      if (current) writeSession(null);
      return null;
    }
    const payload = await response.json() as {
      data?: { user?: { id: string; role: 'citizen' | 'officer' | 'admin'; department_id?: string; display_name: string } | null };
    };
    const user = payload.data?.user;
    if (!user) {
      const current = readStoredSession();
      if (current) writeSession(null);
      return null;
    }
    if (user.role === 'citizen') {
      const citizenSession: UserSession = {
        authenticated: true,
        role: 'citizen',
        user_id: user.id,
        display_name: user.display_name,
        login_at: new Date().toISOString(),
        is_demo_session: true,
      };
      writeSession(citizenSession);
      return citizenSession;
    }
    return loginAsOfficer(user.id, user.role, user.department_id);
  } catch {
    return readStoredSession();
  }
}

export async function logout(): Promise<void> {
  const current = readStoredSession();
  if (ENABLE_BACKEND_API && current?.authenticated) {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // Clear the local session even if the API cannot be reached.
    }
  }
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
