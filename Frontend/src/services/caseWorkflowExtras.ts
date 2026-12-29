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
}

export interface InfoRequestNote {
  id: string;
  grievanceId: string;
  message: string;
  requestedBy: string;
  requestedAt: string;
}

const BRANCHES_STORAGE_PREFIX = 'loksahay_parallel_branches_v1:';
const INFO_REQUESTS_STORAGE_PREFIX = 'loksahay_info_requests_v1:';
const ROUTING_APPROVED_PREFIX = 'loksahay_routing_approved_v1:';
const EXTRAS_EVENT = 'loksahay-case-extras-changed';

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
): ParallelDepartmentBranch[] {
  const key = normKey(grievanceId);
  const existing = listParallelBranches(key);
  if (existing.some((b) => b.departmentId === departmentId && b.status === 'active')) {
    return existing;
  }
  const branch: ParallelDepartmentBranch = {
    id: `br-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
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

export function listInfoRequests(grievanceId: string): InfoRequestNote[] {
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

export function addInfoRequest(
  grievanceId: string,
  message: string,
  requestedBy: string,
): InfoRequestNote[] {
  const key = normKey(grievanceId);
  const trimmed = message.trim();
  if (!key || !trimmed) return listInfoRequests(key);
  const note: InfoRequestNote = {
    id: `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    grievanceId: key,
    message: trimmed,
    requestedBy,
    requestedAt: new Date().toISOString(),
  };
  const next = [note, ...listInfoRequests(key)];
  try {
    localStorage.setItem(`${INFO_REQUESTS_STORAGE_PREFIX}${key}`, JSON.stringify(next));
  } catch {
    // Ignore storage failures.
  }
  emitChanged(key);
  return next;
}
