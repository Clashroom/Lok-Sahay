import { api } from './api';
import type {
  CCIDAdminDashboardData,
  CCIDAdminRequestDetail,
  CCIDField,
  CCIDLookupResponse,
  CCIDOfficerDashboardData,
  CCIDRequestRecord,
  CCIDRevealedPayload,
  CitizenCCIDData,
} from '../types/ccid';

export function lookupGrievanceCCID(grievanceId: string) {
  return api<CCIDLookupResponse>(
    `officer/ccid/lookup?grievanceId=${encodeURIComponent(grievanceId.trim().toUpperCase())}`,
  );
}

export function fetchOfficerCCIDRequests(params: {
  status?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}) {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  return api<CCIDOfficerDashboardData>(`officer/ccid/requests?${qs.toString()}`);
}

export function submitCCIDRequest(payload: {
  grievanceId: string;
  reasonCategory: string;
  requestedFields: CCIDField[];
  justification: string;
  declarationAccepted: true;
}) {
  return api<CCIDRequestRecord>('officer/ccid/requests', payload, 'POST');
}

export function withdrawCCIDRequest(requestId: string) {
  return api<{ id: string; status: 'WITHDRAWN' }>(
    `officer/ccid/requests/${encodeURIComponent(requestId)}`,
    { action: 'withdraw' },
    'PATCH',
  );
}

export function revealCCIDDetails(requestId: string, password: string) {
  // Password is sent once over same-origin POST; disclosed PII stays in React memory only.
  return api<CCIDRevealedPayload>(
    `officer/ccid/requests/${encodeURIComponent(requestId)}/reveal`,
    { password },
    'POST',
  );
}

export function fetchAdminCCIDDashboard(params: {
  tab?: 'pending' | 'history' | 'audit';
  status?: string;
  departmentId?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}) {
  const qs = new URLSearchParams();
  if (params.tab) qs.set('tab', params.tab);
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.departmentId && params.departmentId !== 'ALL') qs.set('departmentId', params.departmentId);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  return api<CCIDAdminDashboardData>(`admin/ccid/requests?${qs.toString()}`);
}

export function fetchAdminCCIDDetail(requestId: string) {
  return api<CCIDAdminRequestDetail>(
    `admin/ccid/requests?id=${encodeURIComponent(requestId)}`,
  );
}

export function reviewAdminCCIDRequest(
  requestId: string,
  payload:
    | { decision: 'approve'; approvedFields: CCIDField[]; confirmed: true }
    | { decision: 'reject'; rejectionReason: string },
) {
  return api<{
    id: string;
    status: 'APPROVED' | 'REJECTED';
    approved_fields?: CCIDField[];
    expires_at?: string;
    citizen_notification_delivery?: 'queued' | 'unavailable';
  }>(`admin/ccid/requests/${encodeURIComponent(requestId)}`, payload, 'PATCH');
}

export function fetchCitizenCCIDHistory() {
  return api<CitizenCCIDData>('citizen/ccid');
}

export function submitCitizenMisuseReport(payload: {
  requestId: string;
  category: string;
  description: string;
  evidenceNote?: string;
}) {
  return api<{
    id: string;
    report_reference: string;
    status: string;
    created_at: string;
  }>('citizen/ccid/misuse', payload, 'POST');
}
