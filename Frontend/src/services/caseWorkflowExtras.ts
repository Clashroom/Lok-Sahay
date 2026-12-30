import { ENABLE_BACKEND_API } from '../config/siteConfig';
import type { HistoryCaseRow, InfoRequestNote, UserSession } from '../types/domain';
import { getSession } from './authSession';

export interface ParallelDepartmentBranch {
  id: string;
  grievanceId: string;
  departmentId: string;
  departmentName: string;
  note: string;
  assignedBy: string;
  assignedAt: string;
  status: 'active' | 'merged';
  completedAt?: string;
  completedBy?: string;
  completionNote?: string;
}

const BRANCHES_STORAGE_PREFIX = 'loksahay_parallel_branches_v1:';
const INFO_REQUESTS_STORAGE_PREFIX = 'loksahay_info_requests_v1:';
const ROUTING_APPROVED_PREFIX = 'loksahay_routing_approved_v1:';
const APPROVED_INCIDENTS_KEY = 'loksahay_approved_dashboard_incidents_v1';
const EXTRAS_EVENT = 'loksahay-case-extras-changed';

export function listApprovedDashboardIncidentIds(): string[] {
  try {
    const raw = localStorage.getItem(APPROVED_INCIDENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function isIncidentApprovedForDashboard(incidentId: string): boolean {
  const key = normKey(incidentId);
  return listApprovedDashboardIncidentIds().some((id) => normKey(id) === key);
}

export function setIncidentApprovedForDashboard(incidentId: string, approved: boolean): string[] {
  const key = normKey(incidentId);
  if (!key) return listApprovedDashboardIncidentIds();
  const current = listApprovedDashboardIncidentIds().filter((id) => normKey(id) !== key);
  const next = approved ? [key, ...current] : current;
  try {
    localStorage.setItem(APPROVED_INCIDENTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
  emitChanged(key);
  return next;
}

export function getRoutingApprovedState(grievanceId: string): boolean | null {
  const key = normKey(grievanceId);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(`${ROUTING_APPROVED_PREFIX}${key}`);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return null;
  } catch {
    return null;
  }
}

export function setRoutingApprovedState(grievanceId: string, approved: boolean): void {
  const key = normKey(grievanceId);
  if (!key) return;
  try {
    localStorage.setItem(`${ROUTING_APPROVED_PREFIX}${key}`, approved ? '1' : '0');
  } catch {
    // Ignore storage failures.
  }
  emitChanged(key);
}

function normKey(grievanceId: string): string {
  return grievanceId.trim().toUpperCase();
}

function emitChanged(grievanceId: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(EXTRAS_EVENT, { detail: { grievanceId: normKey(grievanceId) } }));
}

export { emitChanged as notifyInfoSaved };

export function subscribeCaseExtras(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (e: StorageEvent) => {
    if (
      !e.key ||
      e.key.startsWith(BRANCHES_STORAGE_PREFIX) ||
      e.key.startsWith(INFO_REQUESTS_STORAGE_PREFIX)
    ) {
      listener();
    }
  };
  window.addEventListener(EXTRAS_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EXTRAS_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function listParallelBranches(grievanceId: string): ParallelDepartmentBranch[] {
  const key = normKey(grievanceId);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(`${BRANCHES_STORAGE_PREFIX}${key}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ParallelDepartmentBranch[]) : [];
  } catch {
    return [];
  }
}

export function addParallelBranch(
  grievanceId: string,
  departmentId: string,
  departmentName: string,
  note: string,
  assignedBy: string,
  forcedId?: string,
): ParallelDepartmentBranch[] {
  const key = normKey(grievanceId);
  const existing = listParallelBranches(key);
  if (existing.some((b) => b.departmentId === departmentId && b.status === 'active')) {
    return existing;
  }
  const branch: ParallelDepartmentBranch = {
    id: forcedId || `br-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    grievanceId: key,
    departmentId,
    departmentName,
    note: note.trim(),
    assignedBy,
    assignedAt: new Date().toISOString(),
    status: 'active',
  };
  const next = [...existing, branch];
  try {
    localStorage.setItem(`${BRANCHES_STORAGE_PREFIX}${key}`, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
  emitChanged(key);
  return next;
}

export function toggleParallelBranchMerged(
  grievanceId: string,
  branchId: string,
): ParallelDepartmentBranch[] {
  const key = normKey(grievanceId);
  const next = listParallelBranches(key).map((b) => {
    if (b.id !== branchId) return b;
    const nowMerged = b.status === 'active';
    return {
      ...b,
      status: (nowMerged ? 'merged' : 'active') as 'active' | 'merged',
      completedAt: nowMerged ? new Date().toISOString() : undefined,
    };
  });
  try {
    localStorage.setItem(`${BRANCHES_STORAGE_PREFIX}${key}`, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
  emitChanged(key);
  return next;
}

export function removeParallelBranch(
  grievanceId: string,
  branchId: string,
): ParallelDepartmentBranch[] {
  const key = normKey(grievanceId);
  const next = listParallelBranches(key).filter((b) => b.id !== branchId);
  try {
    localStorage.setItem(`${BRANCHES_STORAGE_PREFIX}${key}`, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
  emitChanged(key);
  return next;
}

export function infoRequestsFor(row: HistoryCaseRow): InfoRequestNote[] {
  return ENABLE_BACKEND_API ? row.info_requests ?? [] : listInfoRequests(row.grievance_id);
}

export function needsInfo(row: HistoryCaseRow) {
  return row.status !== 'Resolved' && row.status !== 'Closed' && infoRequestsFor(row).some(note => !note.replyId);
}

function listInfoRequests(grievanceId: string): InfoRequestNote[] {
  const key = normKey(grievanceId);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(`${INFO_REQUESTS_STORAGE_PREFIX}${key}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InfoRequestNote[]) : [];
  } catch {
    return [];
  }
}

// Preview only. Connected cases never read or write browser-stored messages.
export function savePreviewInfo(grievanceId: string, text: string, requestId?: string) {
  const key = normKey(grievanceId);
  const notes = listInfoRequests(key);
  const id = 'req-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  const now = new Date().toISOString();
  if (requestId) {
    const question = notes.find(note => note.id === requestId);
    if (!question || question.replyId) return false;
    Object.assign(question, { replyId: id, reply: text, repliedAt: now });
  } else {
    notes.unshift({ id, message: text, requestedAt: now, requestedBy: getSession()?.user_id });
  }
  localStorage.setItem(INFO_REQUESTS_STORAGE_PREFIX + key, JSON.stringify(notes));
  emitChanged(key);
  return true;
}

export function previewInfoNotices(session: UserSession) {
  return Object.keys(localStorage).filter(key => key.startsWith(INFO_REQUESTS_STORAGE_PREFIX)).flatMap(key => {
    const grievanceId = key.slice(INFO_REQUESTS_STORAGE_PREFIX.length);
    return listInfoRequests(grievanceId).flatMap(note => {
      if (session.role === 'citizen') {
        return [{ id: note.id, grievanceId, action: 'REQUEST_INFO', createdAt: note.requestedAt }];
      }
      if (!note.replyId || !note.repliedAt || (note.requestedBy && note.requestedBy !== session.user_id)) return [];
      return [{ id: note.replyId, grievanceId, action: 'CITIZEN_REPLY_INFO', createdAt: note.repliedAt }];
    });
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
