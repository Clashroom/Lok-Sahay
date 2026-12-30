export type CCIDField = 'full_name' | 'mobile' | 'passport_photo' | 'address';

export type DisclosureStatus =
  | 'PENDING_ADMIN'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN'
  | 'ACCESSED'
  | 'EXPIRED'
  | 'REVOKED';

export const CCID_FIELDS: readonly CCIDField[] = [
  'full_name',
  'mobile',
  'passport_photo',
  'address',
] as const;

export const CCID_REASON_CATEGORIES = [
  'Verification of material inconsistencies',
  'Investigation of documented grievance misuse',
  'Field investigation requirements',
  'Direct communication required for resolution',
  'Administrative investigation',
  'Other authorized purpose',
] as const;

export const CCID_MISUSE_CATEGORIES = [
  'Unauthorized contact or harassment',
  'Disclosure outside official department scope',
  'Incorrect or excessive information requested',
  'Suspected data sharing or leakage',
  'Unjustified identity access',
  'Other misuse concern',
] as const;

export interface MaskedComplainantProfileData {
  grievance_id: string;
  category: string;
  department_id: string;
  department_name: string;
  submitted_at: string;
  status: string;
  priority: string;
  masked_description: string;
  is_synthetic_demo: boolean;
  has_profile: boolean;
  available_fields: CCIDField[];
  fields: {
    full_name: string;
    mobile: string;
    email: string;
    address: string;
    identity_verification: string;
    citizen_reference: string;
  };
}

export interface CCIDAccessLogItem {
  id: string;
  actor_id: string;
  actor_role: string;
  action: string;
  field_names: CCIDField[];
  timestamp: string;
  outcome: string;
}

export interface CCIDGrantInfo {
  id: string;
  expires_at: string;
  consumed_at: string | null;
  revoked_at: string | null;
  revocation_reason: string | null;
}

export interface CCIDRequestRecord {
  id: string;
  request_reference: string;
  grievance_id: string;
  department_id: string;
  department_name: string;
  requested_by: string;
  requested_by_name: string;
  reason_category: string;
  justification?: string;
  requested_fields: CCIDField[];
  approved_fields: CCIDField[];
  status: DisclosureStatus;
  reviewed_by: string | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  expires_at: string | null;
  created_at: string;
  updated_at: string;
  is_synthetic_demo: boolean;
  grant: CCIDGrantInfo | null;
  access_logs: CCIDAccessLogItem[];
}

export interface CCIDLookupResponse {
  profile: MaskedComplainantProfileData;
  activeRequest: CCIDRequestRecord | null;
  demoMode: boolean;
}

export interface CCIDOfficerDashboardData {
  summary: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  items: CCIDRequestRecord[];
}

export interface CCIDAuditLogEntry {
  id: string;
  request_id: string;
  request_reference: string;
  grievance_id: string;
  department_id: string;
  department_name: string;
  actor_id: string;
  actor_name: string;
  actor_role: string;
  action: string;
  field_names: CCIDField[];
  timestamp: string;
  outcome: string;
}

export interface CCIDAdminDashboardData {
  summary: {
    pending: number;
    approvedToday: number;
    rejectedToday: number;
    completed: number;
  };
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  items: CCIDRequestRecord[];
  audit: CCIDAuditLogEntry[];
}

export interface CCIDAdminRequestDetail {
  request: CCIDRequestRecord;
  profile: MaskedComplainantProfileData | null;
}

export interface CCIDRevealedPayload {
  request_reference: string;
  grievance_id: string;
  authorized_officer_id: string;
  accessed_at: string;
  approved_fields: CCIDField[];
  is_synthetic_demo: boolean;
  auto_hide_seconds: number;
  citizen_notification_delivery: 'queued' | 'unavailable';
  fields: Partial<Record<CCIDField, string>>;
}

export interface CitizenCCIDHistoryEntry {
  request_id: string;
  request_reference: string;
  grievance_id: string;
  department_name: string;
  authorized_officer_designation: string;
  approved_categories: string[];
  citizen_purpose: string;
  authorized_at: string | null;
  accessed_at: string | null;
  status: DisclosureStatus;
  approval_whatsapp_state: string;
  access_whatsapp_state: string | null;
}

export interface CitizenMisuseReportItem {
  id: string;
  report_reference: string;
  request_id: string;
  grievance_id: string;
  category: string;
  status: string;
  created_at: string;
}

export interface CitizenCCIDData {
  entries: CitizenCCIDHistoryEntry[];
  misuseReports: CitizenMisuseReportItem[];
}
