export type PriorityLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type CaseStatus =
  | 'Submitted'
  | 'Received'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Closed'
  | 'Reopened';

export type ResolutionActor =
  | 'NOT_RESOLVED'
  | 'HUMAN_OFFICER'
  | 'AI_SYSTEM_DEMO'
  | 'CITIZEN_CONFIRMED'
  | string;

export interface PolicyQuestion {
  field_id: string;
  prompt: string;
  type: 'text' | 'integer' | 'boolean' | 'enum';
  constraint: string;
}

export interface CategoryMasterRow {
  policy_version?: string;
  questions?: PolicyQuestion[];
  category_id: string;
  category: string;
  subcategory: string;
  responsible_department_id: string;
  responsible_department: string;
  default_assignee: string;
  sla_days: number;
  sensitive: boolean;
  identity_hiding: boolean;
  default_priority: PriorityLevel;
  auto_resolution_allowed: boolean;
  policy_note: string;
}

export interface DepartmentDirectoryRow {
  department_id: string;
  department_name: string;
  service_scope: string;
  jurisdiction_type: string;
  jurisdiction_mapping: string;
  contact_email_demo: string;
  contact_channel: string;
  mock_webhook_id: string;
  is_real_contact: boolean;
  notes: string;
}

export interface CaseTimelineEvent {
  previous_owner?: string | null;
  next_owner?: string | null;
  trigger?: 'dispute' | 'deadline' | 'approval';
  id: string;
  timestamp: string;
  actor: string;
  title: string;
  titleHi?: string;
  titleMr?: string;
  detail: string;
  detailHi?: string;
  detailMr?: string;
  status: 'completed' | 'active' | 'pending';
  channelNote?: string;
}

export type RetrievalMode =
  | 'pgvector'
  | 'postgres-json-cosine'
  | 'in-memory-fallback'
  | 'phrase-only';

export type CaseMemoryOutcomeLabel =
  | 'Inspection pending'
  | 'Repair reported'
  | 'Citizen-confirmed repair'
  | 'Reopened'
  | 'Outcome unverified';

export interface CaseMemoryMatch {
  grievance_id: string;
  incident_id?: string | null;
  source: 'Portal' | 'Archive' | 'Demo' | 'Operational';
  source_kind?: 'Demo' | 'Operational';
  evidence_tier?: 'Demo' | 'Operational';
  complaint: string;
  taluka: string;
  locality: string;
  status: string;
  resolution: string;
  recorded_action?: string;
  outcome_label?: CaseMemoryOutcomeLabel;
  evidence_event?: string;
  match_reasons?: string[];
  verified_fix?: boolean;
  solved?: boolean;
  date: string;
  similarity_score: number;
  retrieval_mode?: RetrievalMode | string;
  model_version?: string;
}

export interface IncidentProposal {
  proposal_id: string;
  incident_key?: string;
  title?: string;
  common_issue?: string;
  category_id?: string;
  category?: string;
  subcategory?: string;
  department_id?: string;
  staff_level?: number;
  taluka?: string;
  locality?: string;
  landmark?: string;
  site?: { taluka?: string; locality?: string; landmark?: string | null };
  candidate_ids: string[];
  candidate_count?: number;
  reason_codes: string[];
  conflicts: string[];
  score: number;
  state: 'PENDING' | 'CONFIRMED' | 'DECLINED' | string;
  candidate_revision: number;
  time_span?: { earliest?: string; latest?: string };
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at?: string;
  summary?: string;
}

export interface ResolveIncidentRequest {
  incidentId: string;
  expectedRevision: number;
  requestId: string;
  resolutionText: string;
}

export type ResolveIncidentResult =
  | {
      ok: true;
      incidentId: string;
      resolvedCount: number;
      requestId: string;
      replayed?: boolean;
      revision?: number;
    }
  | {
      ok: false;
      status: number;
      conflict: boolean;
      code?: string;
      message: string;
    };

export type SlaRiskBand = 'NONE' | 'LOW' | 'WATCH' | 'HIGH' | 'BREACHED';

export interface SlaRiskAssessment {
  rain?: { totalMm: number; peakMm: number; urgent: boolean } | null;
  ruleVersion: string;
  score: number;
  band: SlaRiskBand;
  breached: boolean;
  invalidInterval?: boolean;
  elapsedPct?: number;
  remainingHours?: number;
  idleHours?: number;
  lastWorkAt?: string | null;
  reasonCodes: string[];
  suggestedAction?: string;
  explanation?: string;
}

export interface PossibleRecurrenceMatch {
  pairKey: string;
  priorGrievanceId: string;
  priorIncidentId?: string | null;
  closedAt: string;
  daysSinceClosure: number;
  matchType: 'ASSET_ID' | 'VERIFIED_SITE';
  matchedAssetOrSite: string;
  reason: string;
  explanation: string;
  outcomeLabel: 'Citizen-confirmed repair';
  decision?: 'CONFIRMED' | 'DISMISSED' | 'INSPECTION_REQUESTED' | null;
}

export interface StaffAlertItem {
  id: string;
  eventKey: string;
  kind: 'EARLY_HIGH_RISK' | 'SLA_STAGE' | 'HOTSPOT' | 'POSSIBLE_RECURRENCE';
  departmentId: string;
  scopeKey: string;
  episodeId: string;
  ruleVersion: string;
  state: 'OPEN' | 'ACKNOWLEDGED' | 'CLEARED';
  deliveryState: 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED';
  reasonCodes: string[];
  metadata: Record<string, unknown>;
  openedAt: string;
  acknowledgedBy?: string | null;
  acknowledgedAt?: string | null;
  clearedAt?: string | null;
}

export interface HotspotAnalyticsRow {
  scopeKey?: string;
  departmentId: string;
  categoryId: string;
  taluka: string;
  locality: string;
  reportCount: number;
  incidentCount: number;
  provisionalProposalCount: number;
  openBacklogCount?: number;
  baselineMedian: number | null;
  baselineWindows?: number[];
  deltaFromBaseline?: number | null;
  ratioToBaseline?: number | null;
  spike?: boolean;
  isSpike?: boolean;
  newActivity: boolean;
  insufficientHistory: boolean;
  status?: 'SPIKE' | 'NEW_ACTIVITY' | 'INSUFFICIENT_HISTORY' | 'NORMAL';
  ruleVersion?: string;
  windowLabel?: string;
  reasonCodes?: string[];
  reason?: string;
}

export interface IncidentAnalyticsResponse {
  generatedAt: string;
  ruleVersion: string;
  timezone: string;
  windowLabel: string;
  hotspots: HotspotAnalyticsRow[];
  summary: {
    totalReports: number;
    totalIncidents: number;
    provisionalProposals: number;
    activeSpikes: number;
    confirmedRecurrences: number;
  };
}

export interface InfoRequestNote {
  id: string;
  requestedBy?: string;
  message: string;
  requestedAt: string;
  replyId?: string;
  reply?: string;
  repliedAt?: string;
}

export interface HistoryCaseRow {
  follow_up?: PolicyQuestion[];
  evidence_mode?: string;
  road_check?: {
    good: boolean; matched: string; changed: string; location?: string; timing?: string;
    concerns: string[]; uncertain: string[]; key: string; before: string; after: string;
  };
  policy_review?: boolean;
  policy_deadline?: string;
  parallel_branches?: import('../services/caseWorkflowExtras').ParallelDepartmentBranch[];
  parallel_only?: boolean;
  escalation_level?: number;
  submitted_at?: string;
  escalation_hold?: 'PRIORITY_REVIEW' | 'SENIOR_REVIEW' | 'NO_OWNER' | 'ADMIN_REPORT_REVIEW' | null;
  sla_cycle?: number;
  sla_started_at?: string;
  due_at?: string;
  routing_locked?: boolean;
  transfer_streak?: number;
  previous_department_id?: string | null;
  info_requests?: InfoRequestNote[];
  grievance_id: string;
  attachments?: { id: string; name: string }[];
  resolution_photos?: { id: string; name: string }[];
  complaint_text: string;
  category_id: string;
  category: string;
  subcategory: string;
  department_id: string;
  broad_location_taluka: string;
  broad_location_locality: string;
  submission_date: string;
  resolution_date: string | null;
  status: CaseStatus;
  resolution_text: string;
  citizen_feedback: string;
  priority: PriorityLevel;
  sla_days: number;
  sensitive: boolean;
  identity_hiding: boolean;
  resolution_actor: ResolutionActor;
  ai_auto_closed: boolean;
  data_origin: string;
  incident_id?: string;
  landmark?: string;
  language?: 'en' | 'hi' | 'mr';
  ai_confidence?: number | null;
  ai_rationale?: string;
  policy_version?: string;
  reason_codes?: string[];
  review_reason?: string;
  agreement_label?: string;
  gate_outcome?: string;
  requires_human_review?: boolean;
  priority_floor?: PriorityLevel;
  sla_risk?: SlaRiskAssessment | null;
  assigned_officer?: string;
  assigned_officer_portal_id?: string | null;
  contact_masked?: string;
  aadhaar_masked?: string;
  citizen_name_masked?: string;
  partial_closure?: string;
  timeline_events?: CaseTimelineEvent[];
  closure_feedback?: {
    resolved: boolean;
    comment?: string;
    timestamp: string;
  };
  rating_feedback?: {
    score: number;
    comment?: string;
    timestamp: string;
  };
}

export interface SeedMeta {
  generatedAt: string;
  sourceDir: string;
  counts: {
    categories: number;
    departments: number;
    history: number;
    frontendSampleHistory?: number;
    talukas: number;
    localities: number;
  };
  dateRange: {
    minSubmissionDate: string;
    maxSubmissionDate: string;
  };
  statusCounts: Record<string, number>;
  priorityCounts: Record<string, number>;
  talukas: string[];
  policyAnomalyCount: number;
  policyAnomalies: Array<{
    grievance_id: string;
    category_id: string;
    reason: string;
  }>;
}

export interface IncidentGroup {
  primary_id?: string;
  incident_id: string;
  title: string;
  category_id: string;
  category: string;
  subcategory: string;
  department_id: string;
  taluka: string;
  locality: string;
  priority: PriorityLevel;
  sla_days: number;
  status: 'Unconfirmed Cluster' | 'Confirmed Incident' | 'Resolved' | 'Split';
  member_ids: string[];
  created_at: string;
  summary: string;
  confirmed_by?: string;
  confirmed_at?: string | null;
  membership_revision?: number;
  confirmed_revision?: number | null;
  conflicts?: string[];
  reason_codes?: string[];
  landmark?: string;
  time_span?: { earliest?: string; latest?: string };
  affected_count?: number;
  resolved_count?: number;
  closed_count?: number;
  reopened_count?: number;
  earliest_due_date?: string | null;
  highest_risk_band?: SlaRiskBand | null;
  highest_risk_score?: number | null;
}

export interface AuditLogEntry {
  integrity?: 'verified' | 'invalid' | 'legacy';
  audit_id: string;
  timestamp: string;
  actor_id: string;
  actor_role: UserRole | 'SYSTEM_DEMO';
  action:
    | 'ROUTING_LOOP'
    | 'ASSIGN_PARALLEL'
    | 'COMPLETE_PARALLEL'
    | 'REOPEN_PARALLEL'
    | 'REMOVE_PARALLEL'
    | 'REQUEST_INFO'
    | 'CITIZEN_REPLY_INFO'
    | 'APPROVE_ROUTING'
    | 'OVERRIDE_CLASSIFICATION'
    | 'RESOLVE_CASE'
    | 'REASSIGN_DEPT'
    | 'CONFIRM_INCIDENT'
    | 'SPLIT_INCIDENT'
    | 'MERGE_INCIDENT'
    | 'CITIZEN_CONFIRM_CLOSURE'
    | 'CITIZEN_REOPEN_CASE'
    | 'CITIZEN_FEEDBACK'
    | 'INTAKE_SUBMIT'
    | 'DEMO_CLOCK_RESET';
  target_id: string;
  target_type: 'case' | 'incident' | 'policy' | 'system';
  category_id?: string;
  department_id?: string;
  staff_level?: number;
  sensitive_flag: boolean;
  details_summary: string;
}

export interface SlaAlertItem {
  id: string;
  grievance_id: string;
  category_id: string;
  category: string;
  subcategory: string;
  department_id: string;
  taluka: string;
  locality: string;
  priority: PriorityLevel;
  sla_days: number;
  elapsed_days: number;
  pct_elapsed: number;
  threshold: '50%' | '80%' | '100%';
  status: CaseStatus;
  sensitive: boolean;
  due_date: string;
}

export interface HotspotItem {
  id: string;
  taluka: string;
  locality: string;
  category_id: string;
  category: string;
  subcategory: string;
  open_count: number;
  total_count: number;
  critical_count: number;
  department_id: string;
  window_days: number;
}

export interface RecurrenceItem {
  id: string;
  taluka: string;
  locality: string;
  category_id: string;
  category: string;
  subcategory: string;
  department_id: string;
  total_cases: number;
  reopened_or_unsatisfied_count: number;
  recurrence_rate_pct: number;
  latest_date: string;
}

export type UserRole = 'citizen' | 'officer' | 'admin' | 'postal_desk';

export interface UserSession {
  authenticated: boolean;
  role: UserRole;
  user_id: string;
  display_name: string;
  department_id?: string;
  staff_level?: number;
  ticket_ref?: string;
  mobile_masked?: string;
  aadhaar_masked?: string;
  address_line?: string;
  login_at: string;
  is_demo_session: boolean;
}

export interface ExplainabilityData {
  grievance_id: string;
  category_id: string;
  category: string;
  subcategory: string;
  confidence_score: number;
  calibrated_confidence?: number | null;
  policy_version?: string;
  reason_codes?: string[];
  review_reason?: string;
  agreement_label?: string;
  priority_floor?: PriorityLevel;
  sla_days?: number;
  retrieval_mode?: RetrievalMode | string;
  model_version?: string;
  recommended_department_id: string;
  recommended_department_name: string;
  recommended_priority: PriorityLevel;
  policy_flags: {
    sensitive: boolean;
    identity_hiding: boolean;
    auto_resolution_allowed: boolean;
  };
  matched_keywords: string[];
  rationale: string;
  agent_steps: Array<{
    step: string;
    actor: string;
    summary: string;
    latency_ms: number;
    status: 'done' | 'gated';
  }>;
  similar_cases: Array<{
    grievance_id: string;
    similarity_score: number;
    category_id: string;
    subcategory: string;
    status: CaseStatus;
    resolution_text: string;
    broad_location_taluka: string;
  }>;
}

export interface EvaluationMetrics {
  total_cases: number;
  open_cases: number;
  resolved_or_closed: number;
  sensitive_cases: number;
  sensitive_ai_auto_closed_count: number;
  human_review_compliance_pct: number;
  avg_resolution_days: number;
  sla_within_target_pct: number;
  active_incidents_count: number;
  category_accuracy_demo_pct: number;
  priority_precision_demo_pct: number;
  data_origin_note: string;
}

export interface DemoScenarioIds {
  routine: string;
  resolved: string;
  sensitive: string;
  duplicateCluster: string;
  slaBreach: string;
}
