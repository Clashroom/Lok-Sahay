import { api } from './api';
import demoDepartments from '../data/seed/departments.json';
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
    ticketRef: 'GRV26D00001',
    display_name: 'Rajesh Patil',
  },
];

export const LOCAL_PREVIEW_ACCOUNTS: PreviewAccount[] = [
  ...[...demoDepartments, ...[
    ['D021', 'Road Inspection Cell'], ['D022', 'Water Operations Cell'],
    ['D023', 'Sewer Maintenance Cell'], ['D024', 'Urban Forestry Cell'],
    ['D025', 'Accessibility Cell'], ['D026', 'Health Inspection Cell'],
    ['D027', 'Digital Services Cell'], ['D028', 'Traffic Engineering Cell'],
  ].map(([department_id, department_name]) => ({ department_id, department_name }))].flatMap(({ department_id, department_name }) =>
    [['OFF', 'Duty Officer'], ['SUP', 'Supervisor'], ['SR', 'Senior Officer']]
      .filter(([prefix]) => prefix !== 'OFF' || department_id !== 'D002')
      .map(([prefix, title]) => ({
        id: prefix === 'OFF' && department_id === 'D001' ? 'OFF-ROADS-01' : `${prefix}-${department_id}-01`,
        display_name: title + ' · ' + department_name,
        role: 'officer' as const, department_id, passwordHint: 'demo',
      }))),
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
  if (ENABLE_BACKEND_API) return memorySession;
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
    if (next && !ENABLE_BACKEND_API) {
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
  if (ENABLE_BACKEND_API) throw new Error('Preview sign-in disabled');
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
  if (ENABLE_BACKEND_API) throw new Error('Preview sign-in disabled');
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
  if (!ENABLE_BACKEND_API) return readStoredSession();
  type BackendUser = { id: string; role: UserRole; department_id: string; display_name: string };
  try {
    const { user } = await api<{ user: BackendUser | null }>('auth/me');
    const session = user && {
      authenticated: true, role: user.role, user_id: user.id, display_name: user.display_name,
      department_id: user.department_id, login_at: new Date().toISOString(), is_demo_session: false,
      aadhaar_masked: user.display_name.startsWith('XXXX-XXXX-') ? user.display_name : undefined,
    };
    if (memorySession?.user_id === session?.user_id && memorySession?.role === session?.role &&
        memorySession?.display_name === session?.display_name && memorySession?.department_id === session?.department_id) {
      return memorySession;
    }
    writeSession(session);
    return session;
  } catch (error) {
    writeSession(null);
    throw error;
  }
}

export async function requestOtp(aadhaar: string) {
  const result = await api<{ channel: 'whatsapp' | 'terminal' }>('citizen/otp/request', { aadhaar });
  return result.channel === 'whatsapp' ? 'Check your linked WhatsApp chat for the OTP.'
    : 'Check the backend terminal for your test OTP.';
}

export async function verifyOtp(aadhaar: string, otp: string) {
  await api('citizen/otp/verify', { aadhaar, otp });
  const session = await syncBackendSession();
  if (session?.role !== 'citizen') throw new Error('Could not verify session');
  return session;
}

if (ENABLE_BACKEND_API) {
  window.addEventListener('session-expired', () => writeSession(null));
  window.addEventListener('focus', () => {
    void syncBackendSession().catch(() => { /* The failed check already cleared the session. */ });
  });
}

export async function logout(): Promise<void> {
  if (ENABLE_BACKEND_API) {
    try {
      await api('auth/logout', {});
    } catch {
      window.alert('Sign-out failed. Check the backend and try again.');
      return;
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
