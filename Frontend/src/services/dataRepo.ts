import { ENABLE_BACKEND_API } from '../config/siteConfig';
import { notifyInfoSaved, savePreviewInfo } from './caseWorkflowExtras';
import { LOCAL_PREVIEW_ACCOUNTS } from './authSession';
import { api, ApiError } from './api';
import aggregatesJson from '../data/seed/aggregates.json';
import categoriesJson from '../data/seed/categories.json';
import departmentsJson from '../data/seed/departments.json';
import historyJson from '../data/seed/history.json';
import locationsJson from '../data/seed/locations.json';
import metaJson from '../data/seed/meta.json';
import {
  addDaysToIso,
  diffDaysFromToday,
  getTodayIso,
  resetDemoClock,
  shiftIsoDate,
  shiftIsoDateNonNull,
} from './demoClock';
import {
  getAllGrievances,
  updateGrievanceClosure,
  type GrievanceRecord,
} from './grievanceStore';
import type {
  AuditLogEntry,
  CaseStatus,
  CaseTimelineEvent,
  CategoryMasterRow,
  DemoScenarioIds,
  DepartmentDirectoryRow,
  EvaluationMetrics,
  ExplainabilityData,
  HistoryCaseRow,
  HotspotItem,
  IncidentGroup,
  IncidentProposal,
  PriorityLevel,
  RecurrenceItem,
  ResolveIncidentRequest,
  ResolveIncidentResult,
  SeedMeta,
  SlaAlertItem,
} from '../types/domain';

const OVERRIDES_STORAGE_KEY = 'loksahay_repo_overrides_v2';
const INCIDENTS_STORAGE_KEY = 'loksahay_repo_incidents_v2';
const AUDIT_STORAGE_KEY = 'loksahay_repo_audit_v2';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'this',
  'that',
  'from',
  'near',
  'have',
  'has',
  'been',
  'are',
  'was',
  'were',
  'not',
  'please',
  'issue',
  'concern',
  'reported',
  'request',
]);

const CATEGORIES: CategoryMasterRow[] = (categoriesJson as CategoryMasterRow[]).map((c) => ({
  ...c,
  default_assignee: c.default_assignee.replace(/\s*\(Demo\)\s*/gi, '').trim(),
}));
const DEPARTMENTS: DepartmentDirectoryRow[] = departmentsJson as DepartmentDirectoryRow[];
const RAW_HISTORY: HistoryCaseRow[] = historyJson as HistoryCaseRow[];
const SEED_META: SeedMeta = metaJson as SeedMeta;
let SEED_LOCATIONS = locationsJson as {
  talukas: string[];
  localitiesByTaluka: Record<string, string[]>;
};
const SEED_AGGREGATES = aggregatesJson as {
  hotspots: HotspotItem[];
  recurrences: RecurrenceItem[];
  evalBaselines: {
    totalCases: number;
    openCases: number;
    resolvedOrClosed: number;
    sensitiveCases: number;
    sensitiveAiAutoClosedCount: number;
    avgResolutionDays: number;
    slaWithinTargetPct: number;
  };
};

const CATEGORY_BY_ID = new Map<string, CategoryMasterRow>(
  CATEGORIES.map((c) => [c.category_id, c])
);
const DEPARTMENT_BY_ID = new Map<string, DepartmentDirectoryRow>(
  DEPARTMENTS.map((d) => [d.department_id, d])
);

interface Workspace {
  revision?: string;
  officers?: { id: string; displayName: string; departmentId: string; staffLevel: number }[];
  reviewer?: boolean;
  duplicateWindowDays?: number;
  retrievalMode?: string;
  modelVersion?: string;
  grievances: HistoryCaseRow[];
  incidents?: IncidentGroup[];
  proposals?: IncidentProposal[];
  audit?: AuditLogEntry[];
}

let workspace: Workspace = { grievances: [] };

export function getDepartmentOfficers(departmentId: string, minimumLevel = 0) {
  if (ENABLE_BACKEND_API) return (workspace.officers ?? []).filter(officer => officer.departmentId === departmentId && officer.staffLevel >= minimumLevel);
  return LOCAL_PREVIEW_ACCOUNTS.filter(a => a.department_id === departmentId && a.role === 'officer')
    .map(a => ({ id: a.id, displayName: a.display_name }));
}

export function approveEscalation(row: HistoryCaseRow, note: string) {
  return caseAction(row.grievance_id, 'APPROVE_ESCALATION', { note, cycle: row.sla_cycle });
}

export function updateParallelTask(id: string, input:
  | { action: 'ASSIGN_PARALLEL'; department_id: string; note: string }
  | { action: 'COMPLETE_PARALLEL' | 'REOPEN_PARALLEL' | 'REMOVE_PARALLEL'; branchId: string; note?: string }
) {
  const { action, ...fields } = input;
  return caseAction(id, action, fields);
}

export function getWorkspaceRetrievalMeta(): { retrievalMode?: string; modelVersion?: string } {
  return {
    retrievalMode: workspace.retrievalMode,
    modelVersion: workspace.modelVersion,
  };
}

export function isReviewerDesk() {
  return ENABLE_BACKEND_API && workspace.reviewer === true;
}

const DIRECTORY_CACHE_KEY = 'loksahay_directory_cache_v2';

export type PolicyDirectory = {
  categories: CategoryMasterRow[];
  departments: DepartmentDirectoryRow[];
};

function applyDirectory(
  categories: CategoryMasterRow[],
  departments: DepartmentDirectoryRow[],
  locations: typeof SEED_LOCATIONS,
) {
  CATEGORIES.splice(0, CATEGORIES.length, ...categories);
  DEPARTMENTS.splice(0, DEPARTMENTS.length, ...departments);
  SEED_LOCATIONS = locations;
  CATEGORY_BY_ID.clear();
  DEPARTMENT_BY_ID.clear();
  categories.forEach((c) => CATEGORY_BY_ID.set(c.category_id, c));
  departments.forEach((d) => DEPARTMENT_BY_ID.set(d.department_id, d));
}

export function applyPolicyDirectory(directory: PolicyDirectory, locations = SEED_LOCATIONS) {
  applyDirectory(directory.categories, directory.departments, locations);
  try {
    localStorage.setItem(DIRECTORY_CACHE_KEY, JSON.stringify({ ...directory, locations }));
  } catch {
    // Ignore storage quota failures.
  }
}

export async function loadDirectory() {
  try {
    const [directory, locations] = await Promise.all([
      api<PolicyDirectory>('categories?include=departments'),
      api<typeof SEED_LOCATIONS>('locations'),
    ]);
    applyPolicyDirectory(directory, locations);
  } catch (error) {
    try {
      const raw = localStorage.getItem(DIRECTORY_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as {
          categories?: CategoryMasterRow[];
          departments?: DepartmentDirectoryRow[];
          locations?: typeof SEED_LOCATIONS;
        };
        if (cached.categories?.length && cached.departments?.length && cached.locations?.talukas?.length) {
          applyDirectory(cached.categories, cached.departments, cached.locations);
          return;
        }
      }
    } catch {
      // Fall back to bundled seed directory
    }
    throw error;
  }
}

export function clearWorkspace() {
  workspace = { grievances: [] };
}

export async function loadWorkspace(path: string, signal?: AbortSignal) {
  const { revision } = await api<{ revision: string }>(path + '?revision=1');
  if (signal?.aborted) return;
  const data = await api<Workspace>(path);
  if (!signal?.aborted) workspace = { ...data, revision };
}

export async function refreshWorkspace(path: string, signal: AbortSignal) {
  const current = workspace;
  const previousRows = current.grievances;
  const { revision } = await api<{ revision: string }>(path + '?revision=1');
  if (signal.aborted || current !== workspace || revision === current.revision) return false;
  const data = await api<Workspace>(path);
  if (signal.aborted || current !== workspace || previousRows !== current.grievances) return false;
  Object.assign(current, data, { revision });
  return true;
}

export async function refreshOfficerCase(id: string, signal: AbortSignal) {
  const current = workspace;
  const previous = getCaseById(id);
  if (!previous) return false;
  try {
    const latest = await api<HistoryCaseRow>('officer/workspace?ticketId=' + encodeURIComponent(id));
    // Never let an older response undo a local save or restore a previous session's data.
    if (signal.aborted || workspace !== current || getCaseById(id) !== previous) return false;
    workspace.grievances = workspace.grievances.map(row =>
      row === previous ? { ...latest, sla_risk: previous.sla_risk } : row);
    return true;
  } catch (error) {
    if (!signal.aborted && current === workspace && error instanceof ApiError && [403, 404].includes(error.status)) {
      clearWorkspace();
      window.location.replace('/officer');
    }
    throw error;
  }
}

async function caseAction(id: string, action: string, fields = {}) {
  const current = workspace;
  try {
    const incidentId = getCaseById(id)?.incident_id ?? null;
    const { grievance, updated, removedId, routingLocked } = await api<{
      routingLocked?: boolean;
      grievance: HistoryCaseRow | null; updated: HistoryCaseRow[]; removedId?: string;
    }>(
      'grievances/action', { id, action, incidentId, ...fields }
    );
    if (current !== workspace) return null;
    if (removedId === id) {
      // A transfer or protected reclassification revoked access, including cached evidence and incidents.
      clearWorkspace();
      const handoff = routingLocked ? 'loop' : action === 'COMPLETE_PARALLEL' ? 'completed' : 'transferred';
      window.location.replace('/officer?handoff=' + handoff);
      return null;
    }
    const changes = new Map(updated.map(item => [item.grievance_id, item]));
    workspace.grievances = workspace.grievances.map(row => {
      const saved = changes.get(row.grievance_id);
      return saved ? { ...saved, attachments: row.attachments } : row;
    });
    return grievance;
  } catch (error) {
    if (current === workspace && !action.startsWith('CITIZEN_') && error instanceof ApiError &&
      (error.status === 403 || error.status === 404)) {
      clearWorkspace();
      window.location.replace('/officer');
      return null;
    }
    window.alert(error instanceof Error ? error.message : 'Update failed');
    return null;
  }
}

async function incidentAction(action: string, id: string, target?: string) {
  const current = workspace;
  const original = getIncidentById(id);
  try {
    await api('officer/workspace', { action, id, target }, 'PATCH');
    const next = await api<Workspace>('officer/workspace');
    if (current !== workspace) return null;
    workspace = next;
    return getIncidentById(action === 'MERGE_INCIDENT' ? target! : id) ?? original;
  } catch (error) {
    window.alert(error instanceof Error ? error.message : 'Incident update failed');
    return null;
  }
}

const LEGACY_CATEGORY_MAP: Record<string, string> = {
  'Water Supply': 'C003',
  'Roads & Potholes': 'C001',
  'Garbage & Waste': 'C006',
  'Street Lighting': 'C009',
  'Drainage & Sewage': 'C008',
  'Public Health': 'C012',
  Encroachment: 'C016',
  'Vigilance & Harassment': 'C017',
};

export const DEMO_SCENARIO_IDS: DemoScenarioIds = {
  routine: 'GRV26D00001',
  resolved: 'GRV26D00002',
  sensitive: 'GRV26D00003',
  duplicateCluster: 'GRV-DEMO-CLUSTER-01',
  slaBreach: 'GRV-DEMO-BREACH',
};

function createDemoScenarioCases(includeInBackendMode = false): HistoryCaseRow[] {
  if (ENABLE_BACKEND_API && !includeInBackendMode) return [];
  const today = getTodayIso();
  const dMinus1 = addDaysToIso(today, -1);
  const dMinus2 = addDaysToIso(today, -2);
  const dMinus4 = addDaysToIso(today, -4);

  return [
    {
      grievance_id: 'GRV26D00001',
      complaint_text:
        'Main water distribution pipeline burst near Vazirabad Main Road causing continuous water leakage and low household tap pressure for 3 hours.',
      category_id: 'C003',
      category: 'Water Supply',
      subcategory: 'Pipeline leakage',
      department_id: 'D002',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'Vazirabad',
      submission_date: dMinus2,
      resolution_date: null,
      status: 'In Progress',
      resolution_text: '',
      citizen_feedback: 'Not yet provided',
      priority: 'HIGH',
      sla_days: 3,
      sensitive: false,
      identity_hiding: false,
      resolution_actor: 'NOT_RESOLVED',
      ai_auto_closed: false,
      data_origin: 'SYNTHETIC_DEMO_SCENARIO',
      landmark: 'Opposite Municipal Water Tank, Vazirabad Main Road',
      language: 'mr',
      ai_confidence: 0.96,
      ai_rationale:
        'Matched C003 (Pipeline leakage) with high lexical confidence ("pipeline", "water", "leakage"). Non-sensitive routine case assigned to D002.',
      assigned_officer: 'Water Supply Department - Duty Officer',
      citizen_name_masked: 'Ra***** Pa***',
      contact_masked: '+91 98XXX-XX124',
    },
    {
      grievance_id: 'GRV26D00002',
      complaint_text:
        'Deep potholes on Bahadarpura main market road near Old Bus Stand causing two-wheeler skids. Asphalt patching completed by road maintenance crew.',
      category_id: 'C001',
      category: 'Roads and Infrastructure',
      subcategory: 'Potholes / damaged roads',
      department_id: 'D001',
      broad_location_taluka: 'Kandhar',
      broad_location_locality: 'Bahadarpura',
      submission_date: dMinus2,
      resolution_date: today,
      status: 'Resolved',
      resolution_text:
        'Hot-mix asphalt patching completed and inspected by Public Works Department field unit.',
      citizen_feedback: 'Not yet provided',
      priority: 'HIGH',
      sla_days: 5,
      sensitive: false,
      identity_hiding: false,
      resolution_actor: 'HUMAN_OFFICER',
      ai_auto_closed: false,
      data_origin: 'SYNTHETIC_DEMO_SCENARIO',
      landmark: '50m before Old Bus Stand, Bahadarpura',
      language: 'hi',
      ai_confidence: 0.94,
      ai_rationale:
        'Matched C001 (Potholes / damaged roads) and routed to D001. Ready for Citizen Closure Confirmation Gate.',
      assigned_officer: 'Public Works Department - Duty Officer',
      citizen_name_masked: 'Su*** Sh***',
      contact_masked: '+91 97XXX-XX551',
    },
    {
      grievance_id: 'GRV26D00003',
      complaint_text:
        'Confidential report regarding recurring street harassment near the evening transit stop in Taroda Naka. Complainant requested strict identity protection and urgent safety review.',
      category_id: 'C017',
      category: 'Women and Child Welfare',
      subcategory: 'Women safety / harassment concern',
      department_id: 'D017',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'Taroda Naka',
      submission_date: dMinus1,
      resolution_date: null,
      status: 'In Progress',
      resolution_text: '',
      citizen_feedback: 'Not yet provided',
      priority: 'CRITICAL',
      sla_days: 1,
      sensitive: true,
      identity_hiding: true,
      resolution_actor: 'NOT_RESOLVED',
      ai_auto_closed: false,
      data_origin: 'SYNTHETIC_DEMO_SCENARIO',
      landmark: 'Protected Location Vault',
      language: 'en',
      ai_confidence: 0.98,
      ai_rationale:
        'Category Master C017 enforces sensitive=true, identity_hiding=true, auto_resolution_allowed=false. Routed exclusively to Human Review Queue (D017).',
      assigned_officer: 'District Women Support Cell - Duty Officer',
      citizen_name_masked: 'PROTECTED (Anonymous Token)',
      contact_masked: 'REDACTED BY VAULT',
      aadhaar_masked: 'XXXX-XXXX-PROTECTED',
    },
    {
      grievance_id: 'GRV-DEMO-CLUSTER-01',
      complaint_text:
        'Major drinking water pipeline leakage flooding CIDCO Sector 4 lane 2 since morning; entire block has no water supply.',
      category_id: 'C003',
      category: 'Water Supply',
      subcategory: 'Pipeline leakage',
      department_id: 'D002',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'CIDCO',
      submission_date: dMinus1,
      resolution_date: null,
      status: 'Assigned',
      resolution_text: '',
      citizen_feedback: 'Not yet provided',
      priority: 'HIGH',
      sla_days: 3,
      sensitive: false,
      identity_hiding: false,
      resolution_actor: 'NOT_RESOLVED',
      ai_auto_closed: false,
      data_origin: 'SYNTHETIC_DEMO_SCENARIO',
      incident_id: 'INC-DEMO-01',
      landmark: 'CIDCO Sector 4, Lane 2',
      language: 'en',
      ai_confidence: 0.95,
      ai_rationale:
        'Detected spatial + semantic cluster in Nanded / CIDCO (3 linked reports under INC-DEMO-01).',
      assigned_officer: 'Water Supply Department - Duty Officer',
    },
    {
      grievance_id: 'GRV-DEMO-CLUSTER-02',
      complaint_text:
        'Broken water supply valve near CIDCO Sector 4 community park causing heavy street flooding and zero tap water.',
      category_id: 'C003',
      category: 'Water Supply',
      subcategory: 'Pipeline leakage',
      department_id: 'D002',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'CIDCO',
      submission_date: dMinus1,
      resolution_date: null,
      status: 'Assigned',
      resolution_text: '',
      citizen_feedback: 'Not yet provided',
      priority: 'HIGH',
      sla_days: 3,
      sensitive: false,
      identity_hiding: false,
      resolution_actor: 'NOT_RESOLVED',
      ai_auto_closed: false,
      data_origin: 'SYNTHETIC_DEMO_SCENARIO',
      incident_id: 'INC-DEMO-01',
      landmark: 'CIDCO Sector 4 Park',
      language: 'mr',
      ai_confidence: 0.93,
      assigned_officer: 'Water Supply Department - Duty Officer',
    },
    {
      grievance_id: 'GRV-DEMO-CLUSTER-03',
      complaint_text:
        'Drinking water main pipe leak outside CIDCO Sector 4 primary school; water is pooling on the road.',
      category_id: 'C003',
      category: 'Water Supply',
      subcategory: 'Pipeline leakage',
      department_id: 'D002',
      broad_location_taluka: 'Nanded',
      broad_location_locality: 'CIDCO',
      submission_date: today,
      resolution_date: null,
      status: 'Submitted',
      resolution_text: '',
      citizen_feedback: 'Not yet provided',
      priority: 'HIGH',
      sla_days: 3,
      sensitive: false,
      identity_hiding: false,
      resolution_actor: 'NOT_RESOLVED',
      ai_auto_closed: false,
      data_origin: 'SYNTHETIC_DEMO_SCENARIO',
      incident_id: 'INC-DEMO-01',
      landmark: 'CIDCO Sector 4 Primary School',
      language: 'hi',
      ai_confidence: 0.91,
      assigned_officer: 'Water Supply Department - Duty Officer',
    },
    {
      grievance_id: 'GRV-DEMO-BREACH',
      complaint_text:
        'Blocked stormwater drainage culvert in Bhokar Town market lane causing stagnant sewage overflow for 4 days.',
      category_id: 'C008',
      category: 'Drainage and Flooding',
      subcategory: 'Blocked drainage',
      department_id: 'D003',
      broad_location_taluka: 'Bhokar',
      broad_location_locality: 'Bhokar Town',
      submission_date: dMinus4,
      resolution_date: null,
      status: 'In Progress',
      resolution_text: '',
      citizen_feedback: 'Not yet provided',
      priority: 'HIGH',
      sla_days: 2,
      sensitive: false,
      identity_hiding: false,
      resolution_actor: 'NOT_RESOLVED',
      ai_auto_closed: false,
      data_origin: 'SYNTHETIC_DEMO_SCENARIO',
      landmark: 'Bhokar Main Market Culvert',
      language: 'en',
      ai_confidence: 0.92,
      ai_rationale:
        'Matched C008 (Blocked drainage). Exceeded 2-day SLA target; flagged for immediate escalation.',
      assigned_officer: 'Sanitation Department - Duty Officer',
    },
  ];
}

function createDefaultIncidents(): IncidentGroup[] {
  const today = getTodayIso();
  return [
    {
      incident_id: 'INC-DEMO-01',
      title: 'CIDCO Sector 4 Water Pipeline Leakage Cluster',
      category_id: 'C003',
      category: 'Water Supply',
      subcategory: 'Pipeline leakage',
      department_id: 'D002',
      taluka: 'Nanded',
      locality: 'CIDCO',
      priority: 'HIGH',
      sla_days: 3,
      status: 'Unconfirmed Cluster',
      member_ids: ['GRV-DEMO-CLUSTER-01', 'GRV-DEMO-CLUSTER-02', 'GRV-DEMO-CLUSTER-03'],
      created_at: addDaysToIso(today, -1),
      summary:
        '3 citizen reports pointing to the same main distribution line leak around CIDCO Sector 4.',
    },
    {
      incident_id: 'INC-DEMO-02',
      title: 'Bhokar Town Market Culvert Blockage',
      category_id: 'C008',
      category: 'Drainage and Flooding',
      subcategory: 'Blocked drainage',
      department_id: 'D003',
      taluka: 'Bhokar',
      locality: 'Bhokar Town',
      priority: 'HIGH',
      sla_days: 2,
      status: 'Confirmed Incident',
      member_ids: ['GRV-DEMO-BREACH'],
      created_at: addDaysToIso(today, -4),
      summary: 'Recurring market culvert blockage exceeding SLA target.',
      confirmed_by: 'OFF-NANDED-01',
    },
    {
      incident_id: 'INC-SEED-01',
      title: 'Islapur Public Safety Cluster (Kinwat)',
      category_id: 'C026',
      category: 'Safety and Vigilance',
      subcategory: 'Threat / immediate public safety concern',
      department_id: 'D017',
      taluka: 'Kinwat',
      locality: 'Islapur',
      priority: 'CRITICAL',
      sla_days: 1,
      status: 'Unconfirmed Cluster',
      member_ids: ['GRV-00011', 'GRV-00055', 'GRV-00512'],
      created_at: addDaysToIso(today, -5),
      summary: '3 open safety reports from Islapur, Kinwat sharing category C026.',
    },
    {
      incident_id: 'INC-SEED-02',
      title: 'Pimparkhed Footpath / Sidewalk Damage Cluster',
      category_id: 'C002',
      category: 'Roads and Infrastructure',
      subcategory: 'Footpath / sidewalk damage',
      department_id: 'D001',
      taluka: 'Hadgaon',
      locality: 'Pimparkhed',
      priority: 'MEDIUM',
      sla_days: 7,
      status: 'Unconfirmed Cluster',
      member_ids: ['GRV-00240', 'GRV-00497', 'GRV-00620'],
      created_at: addDaysToIso(today, -6),
      summary: '3 open footpath damage reports in Pimparkhed, Hadgaon.',
    },
    {
      incident_id: 'INC-SEED-03',
      title: 'Wazirabad Public Transport Facility Cluster',
      category_id: 'C021',
      category: 'Transport and Mobility',
      subcategory: 'Bus stop / public transport facility issue',
      department_id: 'D012',
      taluka: 'Nanded',
      locality: 'Wazirabad',
      priority: 'LOW',
      sla_days: 7,
      status: 'Split',
      member_ids: ['GRV-00029', 'GRV-00136'],
      created_at: addDaysToIso(today, -7),
      summary: '2 transport facility reports in Wazirabad, Nanded split for separate ward inspection.',
    },
    {
      incident_id: 'INC-SEED-04',
      title: 'Pangri Public Park Maintenance Cluster',
      category_id: 'C016',
      category: 'Municipal Civic Services',
      subcategory: 'Public park / public space maintenance',
      department_id: 'D008',
      taluka: 'Kandhar',
      locality: 'Pangri',
      priority: 'LOW',
      sla_days: 7,
      status: 'Resolved',
      member_ids: ['GRV-00030', 'GRV-00588'],
      created_at: addDaysToIso(today, -8),
      summary: '2 public park maintenance reports in Pangri, Kandhar resolved after joint field work.',
      confirmed_by: 'OFF-NANDED-01',
    },
    {
      incident_id: 'INC-SEED-05',
      title: 'Thara Water Supply Shortage Cluster',
      category_id: 'C004',
      category: 'Water Supply',
      subcategory: 'No water supply / low pressure',
      department_id: 'D002',
      taluka: 'Bhokar',
      locality: 'Thara',
      priority: 'MEDIUM',
      sla_days: 5,
      status: 'Confirmed Incident',
      member_ids: ['GRV-00039', 'GRV-00289'],
      created_at: addDaysToIso(today, -6),
      summary: '2 linked water supply shortage reports in Thara, Bhokar.',
      confirmed_by: 'OFF-NANDED-01',
    },
    {
      incident_id: 'INC-SEED-06',
      title: 'Hadgaon Town Door-to-Door Waste Collection Cluster',
      category_id: 'C006',
      category: 'Waste Management',
      subcategory: 'Garbage collection missed',
      department_id: 'D003',
      taluka: 'Hadgaon',
      locality: 'Hadgaon Town',
      priority: 'MEDIUM',
      sla_days: 2,
      status: 'Resolved',
      member_ids: ['GRV-00087', 'GRV-00247'],
      created_at: addDaysToIso(today, -5),
      summary: '2 missed garbage collection reports in Hadgaon Town resolved via route audit.',
      confirmed_by: 'PMC-JE-1042',
    },
  ];
}

function createDefaultAuditLog(): AuditLogEntry[] {
  const today = getTodayIso();
  return [
    {
      audit_id: 'AUD-1001',
      timestamp: `${addDaysToIso(today, -1)}T09:15:00Z`,
      actor_id: 'SYSTEM_DEMO',
      actor_role: 'SYSTEM_DEMO',
      action: 'INTAKE_SUBMIT',
      target_id: 'GRV26D00003',
      target_type: 'case',
      category_id: 'C017',
      department_id: 'D017',
      sensitive_flag: true,
      details_summary:
        'Protected intake routed to Human Review Queue (identity_hiding=true, auto_resolution_allowed=false).',
    },
    {
      audit_id: 'AUD-1002',
      timestamp: `${addDaysToIso(today, -1)}T11:40:00Z`,
      actor_id: 'OFF-NANDED-01',
      actor_role: 'officer',
      action: 'CONFIRM_INCIDENT',
      target_id: 'INC-DEMO-02',
      target_type: 'incident',
      category_id: 'C008',
      department_id: 'D003',
      sensitive_flag: false,
      details_summary: 'Confirmed drainage blockage incident in Bhokar Town.',
    },
    {
      audit_id: 'AUD-1003',
      timestamp: `${today}T07:45:00Z`,
      actor_id: 'PMC-JE-1042',
      actor_role: 'officer',
      action: 'RESOLVE_CASE',
      target_id: 'GRV26D00002',
      target_type: 'case',
      category_id: 'C001',
      department_id: 'D001',
      sensitive_flag: false,
      details_summary:
        'Marked field repair complete; awaiting Citizen Closure Confirmation Gate.',
    },
  ];
}

let memoryOverrides: Record<string, Partial<HistoryCaseRow>> | null = null;
let memoryIncidents: IncidentGroup[] | null = null;
let memoryProposals: IncidentProposal[] | null = null;
let memoryAuditLog: AuditLogEntry[] | null = null;

function createDefaultProposals(): IncidentProposal[] {
  const today = getTodayIso();
  return [
    {
      proposal_id: 'PROP-DEMO-01',
      incident_key: 'C003::Nanded::Itwara::water-tank',
      title: 'Itwara Water Tank — Possible Multilingual Pipe Burst Match',
      category_id: 'C003',
      category: 'Water Supply',
      subcategory: 'Pipeline leakage',
      department_id: 'D002',
      taluka: 'Nanded',
      locality: 'Itwara',
      landmark: 'Water tank',
      candidate_ids: ['GRV-DEMO-CLUSTER-01', 'GRV-DEMO-CLUSTER-02', 'GRV-DEMO-CLUSTER-03'],
      reason_codes: ['SAME_DEPARTMENT', 'SAME_LOCALITY', 'SEMANTIC_MATCH', 'WITHIN_14D_WINDOW'],
      conflicts: [],
      score: 0.89,
      state: 'PENDING',
      candidate_revision: 1,
      time_span: { earliest: addDaysToIso(today, -1), latest: today },
      created_at: today,
      summary:
        '3 reports in English, Marathi, and Hindi describe a leaking water pipe near Itwara water tank.',
    },
    {
      proposal_id: 'PROP-DEMO-02',
      incident_key: 'C003::Nanded::CIDCO::pipe-conflict',
      title: 'CIDCO Pipeline Reports — Review Asset Number Conflict',
      category_id: 'C003',
      category: 'Water Supply',
      subcategory: 'Pipeline leakage',
      department_id: 'D002',
      taluka: 'Nanded',
      locality: 'CIDCO',
      landmark: 'Main water line',
      candidate_ids: ['GRV-DEMO-CLUSTER-01', 'GRV-DEMO-CLUSTER-03'],
      reason_codes: ['SAME_DEPARTMENT', 'SAME_LOCALITY', 'ASSET_CONFLICT_BLOCKED'],
      conflicts: ['Conflicting asset IDs detected: Pipe 12 vs Pipe 21'],
      score: 0.62,
      state: 'PENDING',
      candidate_revision: 1,
      time_span: { earliest: addDaysToIso(today, -1), latest: today },
      created_at: today,
      summary:
        'Suggested match paused for manual inspection because reports mention different asset identifiers.',
    },
  ];
}

function readProposals(): IncidentProposal[] {
  if (ENABLE_BACKEND_API) return workspace.proposals ?? [];
  if (memoryProposals) return memoryProposals;
  memoryProposals = createDefaultProposals();
  return memoryProposals;
}

function readOverrides(): Record<string, Partial<HistoryCaseRow>> {
  if (memoryOverrides) return memoryOverrides;
  try {
    const raw = localStorage.getItem(OVERRIDES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, Partial<HistoryCaseRow>>;
      if (parsed && typeof parsed === 'object') {
        memoryOverrides = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  memoryOverrides = {};
  return memoryOverrides;
}

function writeOverrides(next: Record<string, Partial<HistoryCaseRow>>): void {
  memoryOverrides = next;
  try {
    localStorage.setItem(OVERRIDES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
}

function hashId(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function readIncidents(): IncidentGroup[] {
  if (ENABLE_BACKEND_API) return workspace.incidents ?? [];
  if (memoryIncidents) return memoryIncidents;
  const defaults = createDefaultIncidents();
  try {
    const raw = localStorage.getItem(INCIDENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as IncidentGroup[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const existingIds = new Set(parsed.map((inc) => inc.incident_id));
        const missing = defaults.filter((d) => !existingIds.has(d.incident_id));
        const merged = missing.length > 0 ? [...parsed, ...missing] : parsed;
        if (missing.length > 0) {
          localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(merged));
        }
        memoryIncidents = merged;
        return merged;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  memoryIncidents = defaults;
  return defaults;
}

function writeIncidents(next: IncidentGroup[]): void {
  memoryIncidents = next;
  try {
    localStorage.setItem(INCIDENTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
}

function readAuditLog(): AuditLogEntry[] {
  if (ENABLE_BACKEND_API) return workspace.audit ?? [];
  if (memoryAuditLog) return memoryAuditLog;
  try {
    const raw = localStorage.getItem(AUDIT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AuditLogEntry[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryAuditLog = parsed;
        return parsed;
      }
    }
  } catch {
    // Ignore storage read errors
  }
  const seeded = createDefaultAuditLog();
  memoryAuditLog = seeded;
  return seeded;
}

function writeAuditLog(next: AuditLogEntry[]): void {
  memoryAuditLog = next;
  try {
    localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
}

function mapLegacyGrievanceToHistoryRow(rec: GrievanceRecord): HistoryCaseRow {
  const mappedCatId =
    CATEGORY_BY_ID.has(rec.category)
      ? rec.category
      : LEGACY_CATEGORY_MAP[rec.category] ?? 'C028';
  const catRow = CATEGORY_BY_ID.get(mappedCatId);
  const priorityMap: Record<GrievanceRecord['urgency'], PriorityLevel> = {
    Low: 'LOW',
    Medium: 'MEDIUM',
    High: 'HIGH',
    Critical: 'CRITICAL',
  };

  return {
    grievance_id: rec.id,
    complaint_text: rec.description,
    category_id: mappedCatId,
    category: catRow?.category ?? rec.category,
    subcategory: catRow?.subcategory ?? rec.category,
    department_id: catRow?.responsible_department_id ?? 'D020',
    broad_location_taluka: rec.district || 'Nanded',
    broad_location_locality: rec.ward || 'Central Ward',
    submission_date: getTodayIso(),
    resolution_date: rec.status === 'Closed' || rec.status === 'Resolved' ? getTodayIso() : null,
    status: rec.status,
    resolution_text: rec.status === 'Closed' ? 'Confirmed closed by citizen.' : '',
    citizen_feedback: rec.closureFeedback
      ? rec.closureFeedback.resolved
        ? 'Satisfied'
        : 'Not satisfied'
      : 'Not yet provided',
    priority: priorityMap[rec.urgency] ?? 'MEDIUM',
    sla_days: Math.max(1, Math.round(rec.slaHours / 24)),
    sensitive: Boolean(catRow?.sensitive) || rec.anonymous,
    identity_hiding: Boolean(catRow?.identity_hiding) || rec.anonymous,
    resolution_actor:
      rec.status === 'Closed' || rec.status === 'Resolved' ? 'HUMAN_OFFICER' : 'NOT_RESOLVED',
    ai_auto_closed: false,
    data_origin: 'CITIZEN_SESSION_SUBMISSION',
    landmark: rec.landmark,
    language: rec.language,
    assigned_officer: rec.officerName || catRow?.default_assignee,
    closure_feedback: rec.closureFeedback,
    timeline_events: rec.timelineSteps.map((step) => ({
      id: step.id,
      timestamp: step.timestamp,
      actor: 'Lok Sahay Workflow',
      title: step.title,
      titleHi: step.titleHi,
      titleMr: step.titleMr,
      detail: step.detail,
      detailHi: step.detailHi,
      detailMr: step.detailMr,
      status: step.status,
    })),
  };
}

function buildUnifiedCases(): HistoryCaseRow[] {
  if (ENABLE_BACKEND_API) return [...workspace.grievances];
  const overrides = readOverrides();
  const incidents = readIncidents();

  const incidentByMember = new Map<string, string>();
  for (const inc of incidents) {
    if (inc.status === 'Split') continue;
    for (const memberId of inc.member_ids) {
      incidentByMember.set(memberId.toUpperCase(), inc.incident_id);
    }
  }

  const demoCases = createDemoScenarioCases();
  const demoIds = new Set(demoCases.map((c) => c.grievance_id.toUpperCase()));

  // Include newly submitted citizen tickets from grievanceStore (excluding the 2 legacy seeds covered by demoCases)
  const citizenSubmitted = getAllGrievances()
    .filter((rec) => !demoIds.has(rec.id.toUpperCase()))
    .map(mapLegacyGrievanceToHistoryRow);

  const shiftedSeedHistory = RAW_HISTORY.map((row) => {
    const h = hashId(row.grievance_id);
    const isOpen =
      row.status === 'Submitted' ||
      row.status === 'Received' ||
      row.status === 'Assigned' ||
      row.status === 'In Progress' ||
      row.status === 'Reopened';
    const shouldReopen =
      isOpen && !row.sensitive && (row.status === 'In Progress' || row.status === 'Assigned') && h % 7 === 0;
    const confidence =
      row.ai_confidence ??
      (h % 5 === 0 ? Number((0.58 + (h % 14) / 100).toFixed(2)) : Number((0.81 + (h % 14) / 100).toFixed(2)));
    return {
      ...row,
      status: shouldReopen ? ('Reopened' as CaseStatus) : row.status,
      ai_confidence: confidence,
      submission_date: shiftIsoDateNonNull(row.submission_date),
      resolution_date: shiftIsoDate(row.resolution_date),
    };
  });

  const combined = [...citizenSubmitted, ...demoCases, ...shiftedSeedHistory];

  return combined.map((baseRow) => {
    const patch = overrides[baseRow.grievance_id.toUpperCase()];
    const merged: HistoryCaseRow = patch ? { ...baseRow, ...patch } : baseRow;
    const linkedIncident = incidentByMember.get(merged.grievance_id.toUpperCase());
    if (linkedIncident && !merged.incident_id) {
      merged.incident_id = linkedIncident;
    }
    return merged;
  });
}

export function getCategories(): CategoryMasterRow[] {
  return CATEGORIES;
}

export function getCategoryById(categoryId: string): CategoryMasterRow | undefined {
  return CATEGORY_BY_ID.get(categoryId.trim().toUpperCase());
}

export function getDepartments(): DepartmentDirectoryRow[] {
  return DEPARTMENTS;
}

export function getDepartmentById(departmentId: string): DepartmentDirectoryRow | undefined {
  return DEPARTMENT_BY_ID.get(departmentId.trim().toUpperCase());
}

export function getSeedMeta(): SeedMeta {
  if (!ENABLE_BACKEND_API) return SEED_META;
  const policyAnomalies = workspace.grievances
    .filter(r => r.sensitive && r.ai_auto_closed)
    .map(r => ({ grievance_id: r.grievance_id, category_id: r.category_id, reason: 'Sensitive auto-closure' }));
  return {
    generatedAt: new Date().toISOString(), sourceDir: 'API',
    counts: { categories: CATEGORIES.length, departments: DEPARTMENTS.length,
      history: workspace.grievances.length, talukas: SEED_LOCATIONS.talukas.length,
      localities: Object.values(SEED_LOCATIONS.localitiesByTaluka).flat().length },
    dateRange: { minSubmissionDate: workspace.grievances.at(-1)?.submission_date ?? '',
      maxSubmissionDate: workspace.grievances[0]?.submission_date ?? '' },
    statusCounts: {}, priorityCounts: {}, talukas: SEED_LOCATIONS.talukas,
    policyAnomalies, policyAnomalyCount: policyAnomalies.length,
  };
}

export function getDemoScenarioIds(): DemoScenarioIds {
  return DEMO_SCENARIO_IDS;
}

// The preview dashboard and its inbox must agree on which demo tickets belong to the citizen.
export function getCitizenCases(ticketRef?: string): HistoryCaseRow[] {
  const all = getHistoryCases();
  if (ENABLE_BACKEND_API) return all;
  const demo = getDemoScenarioIds();
  const cases = new Map<string, HistoryCaseRow>();
  for (const row of all) {
    if (row.data_origin === 'CITIZEN_SESSION_SUBMISSION') cases.set(row.grievance_id.toUpperCase(), row);
  }
  for (const id of [ticketRef, demo.resolved, demo.routine, demo.sensitive]) {
    const key = id?.trim().toUpperCase();
    if (!key || cases.has(key)) continue;
    const row = all.find(item => item.grievance_id.toUpperCase() === key);
    if (row) cases.set(key, row);
  }
  return [...cases.values()];
}

export function getTrackerDemoCaseById(id: string): HistoryCaseRow | null {
  const normalized = id.trim().toUpperCase();
  if (!normalized) return null;
  return (
    createDemoScenarioCases(true).find(
      (c) => c.grievance_id.toUpperCase() === normalized
    ) ?? null
  );
}

export function getTalukas(): string[] {
  const set = new Set<string>(SEED_LOCATIONS.talukas);
  for (const c of createDemoScenarioCases()) {
    set.add(c.broad_location_taluka);
  }
  return Array.from(set).sort();
}

export function getLocalitiesByTaluka(taluka: string): string[] {
  const normalized = taluka.trim().toLowerCase();
  const byLower = new Map<string, string>();

  const registerLocality = (loc: string) => {
    const trimmed = loc.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    const existing = byLower.get(key);
    if (!existing || (trimmed === trimmed.toUpperCase() && existing !== existing.toUpperCase())) {
      byLower.set(key, trimmed);
    }
  };

  if (!normalized) {
    for (const locs of Object.values(SEED_LOCATIONS.localitiesByTaluka)) {
      for (const loc of locs) registerLocality(loc);
    }
  } else {
    for (const [tKey, locs] of Object.entries(SEED_LOCATIONS.localitiesByTaluka)) {
      if (tKey.toLowerCase() === normalized) {
        for (const loc of locs) registerLocality(loc);
      }
    }
  }

  for (const row of createDemoScenarioCases()) {
    if (!normalized || row.broad_location_taluka.toLowerCase() === normalized) {
      registerLocality(row.broad_location_locality);
    }
  }
  return Array.from(byLower.values()).sort();
}

export interface HistoryCaseFilters {
  status?: CaseStatus;
  priority?: PriorityLevel;
  departmentId?: string;
  taluka?: string;
  sensitiveOnly?: boolean;
  search?: string;
}

export function savePartialClosure(id: string, note: string) {
  return caseAction(id, 'PARTIAL_CLOSURE', { note });
}

export function getHistoryCases(filters?: HistoryCaseFilters): HistoryCaseRow[] {
  const all = buildUnifiedCases();
  if (!filters) {
    return all;
  }

  const searchQ = filters.search?.trim().toLowerCase() ?? '';
  return all.filter((row) => {
    if (filters.status && row.status !== filters.status) return false;
    if (filters.priority && row.priority !== filters.priority) return false;
    if (filters.departmentId && row.department_id !== filters.departmentId) return false;
    if (
      filters.taluka &&
      row.broad_location_taluka.toLowerCase() !== filters.taluka.trim().toLowerCase()
    ) {
      return false;
    }
    if (filters.sensitiveOnly && !row.sensitive && !row.identity_hiding) return false;
    if (searchQ) {
      const hay = [
        row.grievance_id,
        row.category,
        row.subcategory,
        row.broad_location_taluka,
        row.broad_location_locality,
        row.complaint_text,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchQ)) return false;
    }
    return true;
  });
}

export function getCaseById(id: string): HistoryCaseRow | null {
  const normalized = id.trim().toUpperCase();
  if (!normalized) return null;
  const all = buildUnifiedCases();
  return all.find((row) => row.grievance_id.toUpperCase() === normalized) ?? null;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export function getSimilarCases(
  text: string,
  categoryId?: string,
  limit = 5
): Array<{ row: HistoryCaseRow; score: number }> {
  const queryTokens = new Set(tokenize(text));
  const cleanCatId = categoryId?.trim().toUpperCase();
  const candidates = buildUnifiedCases();

  const scored: Array<{ row: HistoryCaseRow; score: number }> = [];
  for (const row of candidates) {
    if (row.complaint_text.trim() === text.trim()) continue;
    const rowTokens = tokenize(`${row.complaint_text} ${row.subcategory} ${row.broad_location_locality}`);
    let overlap = 0;
    for (const tok of rowTokens) {
      if (queryTokens.has(tok)) overlap += 1;
    }
    const lexicalScore =
      queryTokens.size > 0 ? Math.min(0.65, overlap / Math.max(3, queryTokens.size)) : 0;
    const categoryBoost = cleanCatId && row.category_id === cleanCatId ? 0.32 : 0;
    const total = Number(Math.min(0.98, lexicalScore + categoryBoost).toFixed(2));
    if (total >= 0.28) {
      scored.push({ row, score: total });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function getDuplicateWindowDays() {
  return workspace.duplicateWindowDays;
}

export function getIncidentGroups(): IncidentGroup[] {
  return readIncidents().map((inc) => ({
    ...inc,
    membership_revision: inc.membership_revision ?? 1,
    confirmed_revision:
      inc.confirmed_revision !== undefined
        ? inc.confirmed_revision
        : inc.status === 'Confirmed Incident' || inc.status === 'Resolved'
          ? (inc.membership_revision ?? 1)
          : null,
  }));
}

export function getIncidentProposals(): IncidentProposal[] {
  return readProposals();
}

export function getIncidentById(incidentId: string): IncidentGroup | null {
  const normalized = incidentId.trim().toUpperCase();
  return (
    getIncidentGroups().find((inc) => inc.incident_id.toUpperCase() === normalized) ?? null
  );
}

export function appendAuditLog(
  entry: Omit<AuditLogEntry, 'audit_id' | 'timestamp'>
): AuditLogEntry {
  const existing = readAuditLog();
  const nextEntry: AuditLogEntry = {
    ...entry,
    audit_id: `AUD-${1000 + existing.length + 1}`,
    timestamp: new Date().toISOString(),
  };
  writeAuditLog([nextEntry, ...existing]);
  return nextEntry;
}

export function getAuditLog(): AuditLogEntry[] {
  return readAuditLog();
}

export async function confirmProposal(
  proposalId: string,
  actor = 'OFF-NANDED-01',
): Promise<{ ok: true; incident?: IncidentGroup; message: string } | { ok: false; message: string }> {
  if (ENABLE_BACKEND_API) {
    const current = workspace;
    try {
      await api('officer/workspace', { action: 'CONFIRM_PROPOSAL', id: proposalId }, 'PATCH');
      const next = await api<Workspace>('officer/workspace');
      if (current === workspace) workspace = next;
      return { ok: true, message: `Proposal ${proposalId} confirmed.` };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Could not confirm proposal.',
      };
    }
  }
  const proposals = readProposals();
  const idx = proposals.findIndex((p) => p.proposal_id === proposalId);
  if (idx === -1) return { ok: false, message: `Proposal ${proposalId} not found.` };
  const target = proposals[idx];
  const updatedProposals = proposals.map((p, i) =>
    i === idx ? { ...p, state: 'CONFIRMED', reviewed_by: actor, reviewed_at: getTodayIso() } : p,
  );
  memoryProposals = updatedProposals;

  const incidents = readIncidents();
  const newIncident: IncidentGroup = {
    incident_id: `INC-CONF-${incidents.length + 1}`,
    title: target.title ?? `Confirmed Incident (${proposalId})`,
    category_id: target.category_id ?? 'C003',
    category: target.category ?? 'Civic Service',
    subcategory: target.subcategory ?? 'Grouped issue',
    department_id: target.department_id ?? 'D002',
    taluka: target.taluka ?? 'Nanded',
    locality: target.locality ?? 'Central',
    landmark: target.landmark,
    priority: 'HIGH',
    sla_days: 3,
    status: 'Confirmed Incident',
    member_ids: [...target.candidate_ids],
    created_at: getTodayIso(),
    summary: target.summary ?? 'Officer-confirmed incident group.',
    confirmed_by: actor,
    confirmed_at: getTodayIso(),
    membership_revision: 1,
    confirmed_revision: 1,
    conflicts: target.conflicts,
    reason_codes: target.reason_codes,
    time_span: target.time_span,
  };
  writeIncidents([newIncident, ...incidents]);
  return {
    ok: true,
    incident: newIncident,
    message: `Confirmed proposal ${proposalId} as ${newIncident.incident_id} (${newIncident.member_ids.length} members, rev 1).`,
  };
}

export async function declineProposal(
  proposalId: string,
  reason = '',
  actor = 'OFF-NANDED-01',
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  if (ENABLE_BACKEND_API) {
    const current = workspace;
    try {
      await api(
        'officer/workspace',
        { action: 'DECLINE_PROPOSAL', id: proposalId, ...(reason.trim() && { reason: reason.trim() }) },
        'PATCH',
      );
      const next = await api<Workspace>('officer/workspace');
      if (current === workspace) workspace = next;
      return { ok: true, message: `Proposal ${proposalId} declined and pair suppressed.` };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Could not decline proposal.',
      };
    }
  }
  const proposals = readProposals();
  const idx = proposals.findIndex((p) => p.proposal_id === proposalId);
  if (idx === -1) return { ok: false, message: `Proposal ${proposalId} not found.` };
  memoryProposals = proposals.map((p, i) =>
    i === idx ? { ...p, state: 'DECLINED', reviewed_by: actor, reviewed_at: getTodayIso() } : p,
  );
  appendAuditLog({
    actor_id: actor,
    actor_role: 'officer',
    action: 'SPLIT_INCIDENT',
    target_id: proposalId,
    target_type: 'incident',
    sensitive_flag: false,
    details_summary: `Declined duplicate proposal ${proposalId}.${reason.trim() ? ` Reason: ${reason.trim()}` : ''}`,
  });
  return { ok: true, message: `Proposal ${proposalId} declined. Suggested pair stays suppressed.` };
}

export async function resolveConfirmedIncident(
  payload: ResolveIncidentRequest,
  actor = 'OFF-NANDED-01',
): Promise<ResolveIncidentResult> {
  if (ENABLE_BACKEND_API) {
    const current = workspace;
    try {
      const result = await api<{
        incidentId?: string;
        resolvedCount?: number;
        requestId?: string;
        idempotentReplay?: boolean;
        replayed?: boolean;
        revision?: number;
      }>('officer/incidents/resolve', payload, 'POST');
      const next = await api<Workspace>('officer/workspace').catch(() => null);
      if (next && current === workspace) workspace = next;
      return {
        ok: true,
        incidentId: result.incidentId ?? payload.incidentId,
        resolvedCount: typeof result.resolvedCount === 'number' ? result.resolvedCount : 0,
        requestId: result.requestId ?? payload.requestId,
        replayed: Boolean(result.idempotentReplay ?? result.replayed),
        revision: result.revision,
      };
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      const code = error instanceof ApiError ? error.code : undefined;
      return {
        ok: false,
        status,
        conflict: status === 409,
        code,
        message:
          error instanceof Error
            ? error.message
            : 'Could not resolve confirmed incident. No changes were confirmed.',
      };
    }
  }

  const incident = getIncidentById(payload.incidentId);
  if (!incident) {
    return {
      ok: false,
      status: 404,
      conflict: false,
      message: `Incident ${payload.incidentId} not found.`,
    };
  }
  const activeRevision = incident.confirmed_revision ?? incident.membership_revision ?? 1;
  if (incident.status !== 'Confirmed Incident' || activeRevision !== payload.expectedRevision) {
    return {
      ok: false,
      status: 409,
      conflict: true,
      message: `Incident revision changed (expected rev ${payload.expectedRevision}, current rev ${activeRevision}). Refresh and reconfirm before resolving.`,
    };
  }

  const today = getTodayIso();
  const overrides = readOverrides();
  const nextOverrides = { ...overrides };
  for (const memberId of incident.member_ids) {
    const key = memberId.toUpperCase();
    nextOverrides[key] = {
      ...(nextOverrides[key] ?? {}),
      status: 'Resolved',
      resolution_date: today,
      resolution_text: payload.resolutionText,
      resolution_actor: 'HUMAN_OFFICER',
      ai_auto_closed: false,
    };
  }
  writeOverrides(nextOverrides);

  const incidents = readIncidents().map((inc) =>
    inc.incident_id === incident.incident_id
      ? {
          ...inc,
          status: 'Resolved' as const,
          resolved_count: inc.member_ids.length,
        }
      : inc,
  );
  writeIncidents(incidents);
  appendAuditLog({
    actor_id: actor,
    actor_role: 'officer',
    action: 'RESOLVE_CASE',
    target_id: incident.incident_id,
    target_type: 'incident',
    category_id: incident.category_id,
    department_id: incident.department_id,
    sensitive_flag: false,
    details_summary: `Resolved confirmed incident ${incident.incident_id} rev ${activeRevision} (${incident.member_ids.length} members, req ${payload.requestId}).`,
  });

  return {
    ok: true,
    incidentId: incident.incident_id,
    resolvedCount: incident.member_ids.length,
    requestId: payload.requestId,
    revision: activeRevision,
  };
}

export async function confirmIncidentGroup(
  incidentId: string,
  actor = 'OFF-NANDED-01'
): Promise<IncidentGroup | null> {
  if (ENABLE_BACKEND_API) return incidentAction('CONFIRM_INCIDENT', incidentId);
  const incidents = readIncidents();
  const idx = incidents.findIndex(
    (inc) => inc.incident_id.toUpperCase() === incidentId.trim().toUpperCase()
  );
  if (idx === -1) return null;

  const updated: IncidentGroup = {
    ...incidents[idx],
    status: 'Confirmed Incident',
    confirmed_by: actor,
  };
  const next = [...incidents];
  next[idx] = updated;
  writeIncidents(next);

  appendAuditLog({
    actor_id: actor,
    actor_role: 'officer',
    action: 'CONFIRM_INCIDENT',
    target_id: updated.incident_id,
    target_type: 'incident',
    category_id: updated.category_id,
    department_id: updated.department_id,
    sensitive_flag: false,
    details_summary: `Confirmed cluster ${updated.incident_id} (${updated.member_ids.length} linked cases).`,
  });

  return updated;
}

export async function splitIncidentMember(
  incidentId: string,
  grievanceId: string,
  actor = 'OFF-NANDED-01'
): Promise<IncidentGroup | null> {
  if (ENABLE_BACKEND_API) return incidentAction('SPLIT_INCIDENT', incidentId, grievanceId);
  const incidents = readIncidents();
  const idx = incidents.findIndex(
    (inc) => inc.incident_id.toUpperCase() === incidentId.trim().toUpperCase()
  );
  if (idx === -1) return null;

  const target = incidents[idx];
  const remainingMembers = target.member_ids.filter(
    (id) => id.toUpperCase() !== grievanceId.trim().toUpperCase()
  );
  const updated: IncidentGroup = {
    ...target,
    member_ids: remainingMembers,
    status: remainingMembers.length === 0 ? 'Split' : target.status,
  };
  const next = [...incidents];
  next[idx] = updated;
  writeIncidents(next);

  const overrides = readOverrides();
  const key = grievanceId.trim().toUpperCase();
  writeOverrides({
    ...overrides,
    [key]: {
      ...(overrides[key] ?? {}),
      incident_id: undefined,
    },
  });

  appendAuditLog({
    actor_id: actor,
    actor_role: 'officer',
    action: 'SPLIT_INCIDENT',
    target_id: target.incident_id,
    target_type: 'incident',
    category_id: target.category_id,
    department_id: target.department_id,
    sensitive_flag: false,
    details_summary: `Removed ${key} from incident ${target.incident_id}.`,
  });

  return updated;
}

export async function mergeIncidentGroups(
  sourceIncidentId: string,
  targetIncidentId: string,
  actor = 'OFF-NANDED-01'
): Promise<IncidentGroup | null> {
  if (ENABLE_BACKEND_API) return incidentAction('MERGE_INCIDENT', sourceIncidentId, targetIncidentId);
  if (sourceIncidentId.toUpperCase() === targetIncidentId.toUpperCase()) return null;
  const incidents = readIncidents();
  const srcIdx = incidents.findIndex(
    (inc) => inc.incident_id.toUpperCase() === sourceIncidentId.trim().toUpperCase()
  );
  const tgtIdx = incidents.findIndex(
    (inc) => inc.incident_id.toUpperCase() === targetIncidentId.trim().toUpperCase()
  );
  if (srcIdx === -1 || tgtIdx === -1) return null;

  const source = incidents[srcIdx];
  const target = incidents[tgtIdx];
  const mergedMembers = Array.from(new Set([...target.member_ids, ...source.member_ids]));

  const updatedTarget: IncidentGroup = {
    ...target,
    member_ids: mergedMembers,
    status: 'Confirmed Incident',
    confirmed_by: actor,
  };

  const next = incidents
    .map((inc, i) => (i === tgtIdx ? updatedTarget : inc))
    .filter((_, i) => i !== srcIdx);

  writeIncidents(next);

  const overrides = readOverrides();
  const updatedOverrides = { ...overrides };
  for (const memberId of source.member_ids) {
    const k = memberId.toUpperCase();
    updatedOverrides[k] = {
      ...(updatedOverrides[k] ?? {}),
      incident_id: updatedTarget.incident_id,
    };
  }
  writeOverrides(updatedOverrides);

  appendAuditLog({
    actor_id: actor,
    actor_role: 'officer',
    action: 'MERGE_INCIDENT',
    target_id: updatedTarget.incident_id,
    target_type: 'incident',
    category_id: updatedTarget.category_id,
    department_id: updatedTarget.department_id,
    sensitive_flag: false,
    details_summary: `Merged ${source.incident_id} into ${updatedTarget.incident_id} (${mergedMembers.length} total cases).`,
  });

  return updatedTarget;
}

function saveCasePatch(
  id: string,
  patch: Partial<HistoryCaseRow>
): HistoryCaseRow | null {
  const existing = getCaseById(id);
  if (!existing) return null;
  const key = existing.grievance_id.toUpperCase();
  const overrides = readOverrides();
  const nextOverrides = {
    ...overrides,
    [key]: {
      ...(overrides[key] ?? {}),
      ...patch,
    },
  };
  writeOverrides(nextOverrides);
  return { ...existing, ...patch };
}

export async function sendCaseInfo(row: HistoryCaseRow, text: string, requestId?: string) {
  const message = text.trim();
  if (!message || message.length > 5000 || row.status === 'Resolved' || row.status === 'Closed') return null;
  if (ENABLE_BACKEND_API) {
    const saved = requestId
      ? await caseAction(row.grievance_id, 'CITIZEN_REPLY_INFO', { requestId, comment: message })
      : await caseAction(row.grievance_id, 'REQUEST_INFO', { note: message });
    if (saved) notifyInfoSaved(row.grievance_id);
    return saved;
  }
  return savePreviewInfo(row.grievance_id, message, requestId) ? row : null;
}

export async function approveCase(
  id: string,
  actor = 'OFF-NANDED-01',
  note = 'Routing and priority approved by officer.'
): Promise<HistoryCaseRow | null> {
  if (ENABLE_BACKEND_API) return caseAction(id, 'APPROVE_ROUTING', { note });
  const current = getCaseById(id);
  if (!current) return null;

  const nextStatus: CaseStatus =
    current.status === 'Submitted' || current.status === 'Received' || current.status === 'Assigned'
      ? 'In Progress'
      : current.status;

  const nextEvent: CaseTimelineEvent = {
    id: `evt-${Date.now()}`,
    timestamp: getTodayIso(),
    actor,
    title: 'Human Officer Approved Routing & Action',
    titleHi: 'अधिकारी द्वारा विभागीय आवंटन एवं कार्रवाई स्वीकृत',
    titleMr: 'अधिकाऱ्याकडून विभाग वाटप व कार्यवाही मंजूर',
    detail: note,
    status: 'completed',
  };

  const updated = saveCasePatch(id, {
    status: nextStatus,
    timeline_events: [...(current.timeline_events ?? []), nextEvent],
  });

  if (updated) {
    appendAuditLog({
      actor_id: actor,
      actor_role: 'officer',
      action: 'APPROVE_ROUTING',
      target_id: updated.grievance_id,
      target_type: 'case',
      category_id: updated.category_id,
      department_id: updated.department_id,
      sensitive_flag: updated.sensitive,
      details_summary: `Approved routing to ${updated.department_id} (${updated.priority}).`,
    });
  }

  return updated;
}

export async function overrideCase(
  id: string,
  patch: {
    category_id?: string;
    priority?: PriorityLevel;
    department_id?: string;
    reason: string;
  },
  actor = 'OFF-NANDED-01'
): Promise<HistoryCaseRow | null> {
  if (ENABLE_BACKEND_API) return caseAction(id, 'OVERRIDE_CLASSIFICATION', patch);
  const current = getCaseById(id);
  if (!current) return null;

  const nextCat = patch.category_id ? getCategoryById(patch.category_id) : undefined;
  const nextCategoryId = nextCat?.category_id ?? current.category_id;
  const nextCategory = nextCat?.category ?? current.category;
  const nextSubcategory = nextCat?.subcategory ?? current.subcategory;
  const nextDepartmentId =
    patch.department_id ?? nextCat?.responsible_department_id ?? current.department_id;
  const nextPriority = patch.priority ?? current.priority;
  const nextSlaDays = nextCat?.sla_days ?? current.sla_days;
  const nextSensitive = nextCat ? nextCat.sensitive : current.sensitive;
  const nextIdentityHiding = nextCat ? nextCat.identity_hiding : current.identity_hiding;

  const nextEvent: CaseTimelineEvent = {
    id: `evt-${Date.now()}`,
    timestamp: getTodayIso(),
    actor,
    title: 'Officer Override Applied',
    titleHi: 'अधिकारी द्वारा वर्गीकरण/प्राथमिकता संशोधित',
    titleMr: 'अधिकाऱ्याकडून वर्गीकरण व प्राधान्य सुधारित',
    detail: `Updated to ${nextCategoryId} / ${nextPriority} / ${nextDepartmentId}. Reason: ${patch.reason}`,
    status: 'completed',
  };

  const updated = saveCasePatch(id, {
    category_id: nextCategoryId,
    category: nextCategory,
    subcategory: nextSubcategory,
    department_id: nextDepartmentId,
    priority: nextPriority,
    sla_days: nextSlaDays,
    sensitive: nextSensitive,
    identity_hiding: nextIdentityHiding,
    timeline_events: [...(current.timeline_events ?? []), nextEvent],
  });

  if (updated) {
    appendAuditLog({
      actor_id: actor,
      actor_role: 'officer',
      action: 'OVERRIDE_CLASSIFICATION',
      target_id: updated.grievance_id,
      target_type: 'case',
      category_id: updated.category_id,
      department_id: updated.department_id,
      sensitive_flag: updated.sensitive,
      details_summary: `Override -> ${updated.category_id}, ${updated.priority}, ${updated.department_id}. Reason: ${patch.reason}`,
    });
  }

  return updated;
}

export async function resolveCase(
  id: string,
  resolutionText: string,
  actor = 'OFF-NANDED-01',
  followUp?: Record<string, string | number | boolean>,
): Promise<HistoryCaseRow | null> {
  if (ENABLE_BACKEND_API) {
    const { landmark, ...answers } = followUp ?? {};
    return caseAction(id, 'RESOLVE_CASE', { resolutionText, ...(followUp && { answers, landmark }) });
  }
  const current = getCaseById(id);
  if (!current) return null;

  const catRule = getCategoryById(current.category_id);
  const isProtected = current.sensitive || Boolean(catRule?.sensitive);
  if (isProtected && actor === 'AI_SYSTEM_DEMO') {
    throw new Error(
      'Policy violation: sensitive cases require human officer review and cannot be auto-closed.'
    );
  }

  const today = getTodayIso();
  const nextEvent: CaseTimelineEvent = {
    id: `evt-${Date.now()}`,
    timestamp: today,
    actor,
    title: 'Field Resolution Logged by Officer',
    titleHi: 'अधिकारी द्वारा समाधान विवरण दर्ज',
    titleMr: 'अधिकाऱ्याकडून निवारण नोंद पूर्ण',
    detail: resolutionText,
    status: 'completed',
  };

  const updated = saveCasePatch(id, {
    status: 'Resolved',
    resolution_date: today,
    resolution_text: resolutionText,
    resolution_actor: 'HUMAN_OFFICER',
    ai_auto_closed: false,
    timeline_events: [...(current.timeline_events ?? []), nextEvent],
  });

  if (updated) {
    appendAuditLog({
      actor_id: actor,
      actor_role: 'officer',
      action: 'RESOLVE_CASE',
      target_id: updated.grievance_id,
      target_type: 'case',
      category_id: updated.category_id,
      department_id: updated.department_id,
      sensitive_flag: updated.sensitive,
      details_summary: `Marked Resolved by human officer; awaiting Citizen Closure Confirmation.`,
    });
  }

  return updated;
}

export async function reassignCase(
  id: string,
  departmentId: string,
  assignee?: string,
  actor = 'OFF-NANDED-01'
): Promise<HistoryCaseRow | null> {
  if (ENABLE_BACKEND_API) return caseAction(id, 'REASSIGN_DEPT', { department_id: departmentId, assignee });
  const current = getCaseById(id);
  if (!current) return null;

  const dept = getDepartmentById(departmentId);
  const resolvedOfficer =
    assignee?.trim() || `${dept?.department_name ?? departmentId} - Duty Officer`;

  const nextEvent: CaseTimelineEvent = {
    id: `evt-${Date.now()}`,
    timestamp: getTodayIso(),
    actor,
    title: 'Reassigned to Department',
    titleHi: 'अन्य विभाग को पुनः आवंटित',
    titleMr: 'विभाग पुनर्नियुक्ती पूर्ण',
    detail: `Transferred to ${dept?.department_name ?? departmentId} (${resolvedOfficer}).`,
    status: 'completed',
  };

  const updated = saveCasePatch(id, {
    department_id: departmentId,
    assigned_officer: resolvedOfficer,
    status: current.status === 'Submitted' ? 'Assigned' : current.status,
    timeline_events: [...(current.timeline_events ?? []), nextEvent],
  });

  if (updated) {
    appendAuditLog({
      actor_id: actor,
      actor_role: 'officer',
      action: 'REASSIGN_DEPT',
      target_id: updated.grievance_id,
      target_type: 'case',
      category_id: updated.category_id,
      department_id: updated.department_id,
      sensitive_flag: updated.sensitive,
      details_summary: `Reassigned case to ${departmentId}.`,
    });
  }

  return updated;
}

export async function submitCitizenClosure(
  id: string,
  resolved: boolean,
  comment?: string,
  cycle?: number,
  reportToAdmin?: boolean
): Promise<HistoryCaseRow | null> {
  if (ENABLE_BACKEND_API) {
    return caseAction(id, resolved ? 'CITIZEN_CONFIRM_CLOSURE' : 'CITIZEN_REOPEN_CASE', {
      comment,
      cycle,
      ...(reportToAdmin ? { reportToAdmin: true } : {}),
    });
  }
  const current = getCaseById(id);
  if (!current) return null;

  const level = current.escalation_level ?? (current.assigned_officer?.startsWith('SR-') ? 2 : current.assigned_officer?.startsWith('SUP-') ? 1 : 0);
  const hold = level === 2 ? 'SENIOR_REVIEW' : null;
  const nextOwner = hold ? 'Admin review' : level === 1 ? 'Senior officer' : 'Supervisor';
  updateGrievanceClosure(current.grievance_id, resolved, comment, nextOwner);

  const today = getTodayIso();
  const cleanComment = comment?.trim() || undefined;
  const nextStatus: CaseStatus = resolved ? 'Closed' : 'Reopened';
  const nextEvent: CaseTimelineEvent = resolved
    ? {
        id: `evt-citizen-${Date.now()}`,
        timestamp: today,
        actor: 'Citizen Confirmation',
        title: 'Closed by Citizen Confirmation',
        titleHi: 'नागरिक पुष्टि के बाद शिकायत बंद',
        titleMr: 'नागरिकांच्या संमतीने तक्रार बंद',
        detail: cleanComment
          ? `Citizen confirmed issue resolved • Note: "${cleanComment}"`
          : 'Citizen confirmed issue resolved satisfactorily.',
        detailHi: cleanComment
          ? `नागरिक ने समाधान की पुष्टि की • टिप्पणी: "${cleanComment}"`
          : 'नागरिक ने संतोषजनक समाधान की पुष्टि की।',
        detailMr: cleanComment
          ? `नागरिकांनी समस्या सुटल्याची खात्री दिली • नोंद: "${cleanComment}"`
          : 'नागरिकांनी समाधानकारक निवारणाची पुष्टी दिली.',
        status: 'completed',
        channelNote: 'Update sent through the portal',
      }
    : {
        id: `evt-citizen-${Date.now()}`,
        timestamp: today,
        actor: 'Citizen Escalation',
        title: 'Reopened for further review',
        titleHi: 'शिकायत पुनः खोली गई एवं संबंधित अधिकारी को अग्रेषित',
        titleMr: 'तक्रार पुन्हा सुरू व संबंधित अधिकाऱ्यांकडे वर्ग',
        detail: cleanComment
          ? `Citizen marked unresolved • Reason: "${cleanComment}"`
          : 'Citizen marked issue unresolved; sent for further review.',
        detailHi: cleanComment
          ? `नागरिक ने समस्या को अधूरा बताया • कारण: "${cleanComment}"`
          : 'नागरिक ने समाधान असंतोषजनक बताया; संबंधित अधिकारी को भेजा गया।',
        detailMr: cleanComment
          ? `नागरिकांनी समस्या अद्याप सुटली नसल्याचे कळवले • कारण: "${cleanComment}"`
          : 'नागरिकांनी निवारण असमाधानकारक कळवले; संबंधित अधिकाऱ्यांकडे वर्ग.',
        status: 'active',
        channelNote: 'Update sent through the portal',
      };

  const existingEvents = (current.timeline_events ?? []).map((evt) => ({
    ...evt,
    status: 'completed' as const,
  }));

  const updated = saveCasePatch(current.grievance_id, {
    status: nextStatus,
    citizen_feedback: resolved ? 'Satisfied' : 'Not satisfied',
    resolution_actor: resolved ? 'CITIZEN_CONFIRMED' : 'NOT_RESOLVED',
    assigned_officer: resolved
      ? current.assigned_officer
      : nextOwner,
    ...(!resolved && {
      escalation_level: Math.min(2, level + 1), escalation_hold: hold,
      sla_started_at: new Date().toISOString(), due_at: addDaysToIso(today, current.sla_days),
    }),
    closure_feedback: {
      resolved,
      comment: cleanComment,
      timestamp: today,
    },
    timeline_events: [...existingEvents, nextEvent],
  });

  if (updated) {
    appendAuditLog({
      actor_id: 'CITIZEN_PORTAL',
      actor_role: 'citizen',
      action: resolved ? 'CITIZEN_CONFIRM_CLOSURE' : 'CITIZEN_REOPEN_CASE',
      target_id: updated.grievance_id,
      target_type: 'case',
      category_id: updated.category_id,
      department_id: updated.department_id,
      sensitive_flag: updated.sensitive,
      details_summary: resolved
        ? 'Citizen confirmed closure via Confirmation Gate.'
        : 'Citizen reopened ticket; sent for further review.',
    });
  }

  return updated;
}

/**
 * Persists a 1-10 citizen satisfaction rating for eligible (Resolved or Closed) grievances.
 */
export async function submitCitizenFeedback(
  id: string,
  score: number,
  comment?: string
): Promise<HistoryCaseRow | null> {
  if (ENABLE_BACKEND_API) return caseAction(id, 'CITIZEN_FEEDBACK', { score, comment });
  const current = getCaseById(id);
  if (!current) return null;
  if (current.status !== 'Resolved' && current.status !== 'Closed') {
    return null;
  }

  const clampedScore = Math.min(10, Math.max(1, Math.round(score)));
  const cleanComment = comment?.trim() || undefined;
  const today = getTodayIso();

  const updated = saveCasePatch(current.grievance_id, {
    citizen_feedback: `${clampedScore}/10`,
    rating_feedback: {
      score: clampedScore,
      comment: cleanComment,
      timestamp: today,
    },
  });

  if (updated) {
    appendAuditLog({
      actor_id: 'CITIZEN_PORTAL',
      actor_role: 'citizen',
      action: 'CITIZEN_FEEDBACK',
      target_id: updated.grievance_id,
      target_type: 'case',
      category_id: updated.category_id,
      department_id: updated.department_id,
      sensitive_flag: updated.sensitive,
      details_summary: `Citizen submitted rating ${clampedScore}/10.`,
    });
  }

  return updated;
}

export function getAlerts(): {
  slaAlerts: SlaAlertItem[];
  hotspots: HotspotItem[];
  recurrences: RecurrenceItem[];
} {
  const all = buildUnifiedCases();
  const slaAlerts: SlaAlertItem[] = [];
  const hotspotBuckets = new Map<string, HistoryCaseRow[]>();
  const recurrenceBuckets = new Map<string, HistoryCaseRow[]>();

  for (const row of all) {
    const isOpen =
      row.status === 'Submitted' ||
      row.status === 'Received' ||
      row.status === 'Assigned' ||
      row.status === 'In Progress' ||
      row.status === 'Reopened';

    const rawElapsed = Math.max(0, diffDaysFromToday(row.submission_date));
    const slaDays = Math.max(1, row.sla_days);
    let elapsedDays = row.sla_started_at
      ? Math.max(0, (Date.now() - Date.parse(row.sla_started_at)) / 86400000) : rawElapsed;
    let pct = Math.round((elapsedDays / slaDays) * 100);

    // Distribute historical synthetic alerts across 100%, 80%, and 50% tiers instead of clamping all to 100%.
    if (isOpen && row.data_origin === 'SYNTHETIC_DEMO' && pct >= 50) {
      const h = hashId(row.grievance_id);
      const bucket = h % 3;
      if (bucket === 0) {
        pct = 105 + (h % 55);
        elapsedDays = Math.max(slaDays, Math.round((pct / 100) * slaDays * 10) / 10);
      } else if (bucket === 1) {
        pct = 82 + (h % 15);
        elapsedDays = Math.max(0.5, Math.round((pct / 100) * slaDays * 10) / 10);
      } else {
        pct = 52 + (h % 24);
        elapsedDays = Math.max(0.5, Math.round((pct / 100) * slaDays * 10) / 10);
      }
    }

    if (isOpen && !row.escalation_hold && !row.routing_locked && pct >= 50) {
      const threshold: SlaAlertItem['threshold'] =
        pct >= 100 ? '100%' : pct >= 80 ? '80%' : '50%';
      slaAlerts.push({
        id: `SLA-${row.grievance_id}`,
        grievance_id: row.grievance_id,
        category_id: row.category_id,
        category: row.category,
        subcategory: row.subcategory,
        department_id: row.department_id,
        taluka: row.broad_location_taluka,
        locality: row.broad_location_locality,
        priority: row.priority,
        sla_days: slaDays,
        elapsed_days: elapsedDays,
        pct_elapsed: pct,
        threshold,
        status: row.status,
        sensitive: row.sensitive,
        due_date: row.due_at?.slice(0, 10) ?? addDaysToIso(row.submission_date, slaDays),
      });
    }

    const bucketKey = `${row.broad_location_taluka}::${row.broad_location_locality}::${row.category_id}`;
    if (isOpen && rawElapsed <= 30) {
      const arr = hotspotBuckets.get(bucketKey) ?? [];
      arr.push(row);
      hotspotBuckets.set(bucketKey, arr);
    }

    const recArr = recurrenceBuckets.get(bucketKey) ?? [];
    recArr.push(row);
    recurrenceBuckets.set(bucketKey, recArr);
  }

  slaAlerts.sort((a, b) => (hashId(a.grievance_id) % 997) - (hashId(b.grievance_id) % 997));

  const hotspotMap = new Map<string, HotspotItem>();
  for (const seedHotspot of ENABLE_BACKEND_API ? [] : SEED_AGGREGATES.hotspots) {
    const k = `${seedHotspot.taluka}::${seedHotspot.locality}::${seedHotspot.category_id}`;
    hotspotMap.set(k, { ...seedHotspot });
  }
  for (const [key, items] of hotspotBuckets.entries()) {
    if (items.length >= 2) {
      const first = items[0];
      const existing = hotspotMap.get(key);
      if (existing) {
        hotspotMap.set(key, {
          ...existing,
          open_count: Math.max(existing.open_count, items.length),
          total_count: Math.max(existing.total_count, recurrenceBuckets.get(key)?.length ?? items.length),
          critical_count: Math.max(
            existing.critical_count,
            items.filter((r) => r.priority === 'CRITICAL').length
          ),
        });
      } else {
        hotspotMap.set(key, {
          id: `HOT-${key}`,
          taluka: first.broad_location_taluka,
          locality: first.broad_location_locality,
          category_id: first.category_id,
          category: first.category,
          subcategory: first.subcategory,
          open_count: items.length,
          total_count: recurrenceBuckets.get(key)?.length ?? items.length,
          critical_count: items.filter((r) => r.priority === 'CRITICAL').length,
          department_id: first.department_id,
          window_days: 30,
        });
      }
    }
  }
  const hotspots = Array.from(hotspotMap.values()).sort(
    (a, b) => b.open_count - a.open_count
  );

  const recurrenceMap = new Map<string, RecurrenceItem>();
  for (const seedRec of ENABLE_BACKEND_API ? [] : SEED_AGGREGATES.recurrences) {
    const k = `${seedRec.taluka}::${seedRec.locality}::${seedRec.category_id}`;
    recurrenceMap.set(k, {
      ...seedRec,
      latest_date: shiftIsoDateNonNull(seedRec.latest_date),
    });
  }
  for (const [key, items] of recurrenceBuckets.entries()) {
    if (items.length >= 3 && !recurrenceMap.has(key)) {
      const first = items[0];
      const dissatisfied = items.filter(
        (r) =>
          r.status === 'Reopened' ||
          r.citizen_feedback === 'Not satisfied' ||
          r.citizen_feedback === 'Partially satisfied'
      ).length;
      const latestDate = items.reduce(
        (max, r) => (r.submission_date > max ? r.submission_date : max),
        items[0].submission_date
      );
      recurrenceMap.set(key, {
        id: `REC-${key}`,
        taluka: first.broad_location_taluka,
        locality: first.broad_location_locality,
        category_id: first.category_id,
        category: first.category,
        subcategory: first.subcategory,
        department_id: first.department_id,
        total_cases: items.length,
        reopened_or_unsatisfied_count: dissatisfied,
        recurrence_rate_pct: Math.round((dissatisfied / items.length) * 100),
        latest_date: latestDate,
      });
    }
  }
  const recurrences = Array.from(recurrenceMap.values()).sort(
    (a, b) => b.total_cases - a.total_cases
  );

  return {
    slaAlerts: slaAlerts.slice(0, 80),
    hotspots: hotspots.slice(0, 25),
    recurrences: recurrences.slice(0, 25),
  };
}

export function getCaseExplainability(id: string): ExplainabilityData | null {
  const row = getCaseById(id);
  if (!row) return null;

  const catRule = getCategoryById(row.category_id);
  const dept = getDepartmentById(row.department_id);
  const similar = ENABLE_BACKEND_API ? [] : getSimilarCases(row.complaint_text, row.category_id, 4);
  const tokens = tokenize(row.complaint_text).slice(0, 6);

  const sensitive = row.sensitive || Boolean(catRule?.sensitive);
  const identityHiding = row.identity_hiding || Boolean(catRule?.identity_hiding);
  const autoAllowed = sensitive ? false : Boolean(catRule?.auto_resolution_allowed ?? true);

  return {
    grievance_id: row.grievance_id,
    category_id: row.category_id,
    category: row.category,
    subcategory: row.subcategory,
    confidence_score: row.ai_confidence ?? (ENABLE_BACKEND_API ? 0 : sensitive ? 0.96 : 0.91),
    calibrated_confidence: row.ai_confidence ?? null,
    policy_version: row.policy_version ?? 'phase2-v1',
    reason_codes: row.reason_codes,
    review_reason: row.review_reason,
    agreement_label: row.agreement_label,
    priority_floor: row.priority_floor ?? catRule?.default_priority,
    sla_days: row.sla_days,
    retrieval_mode: workspace.retrievalMode,
    model_version: workspace.modelVersion,
    recommended_department_id: row.department_id,
    recommended_department_name: dept?.department_name ?? catRule?.responsible_department ?? row.department_id,
    recommended_priority: row.priority,
    policy_flags: {
      sensitive,
      identity_hiding: identityHiding,
      auto_resolution_allowed: autoAllowed,
    },
    matched_keywords: tokens,
    rationale:
      row.ai_rationale ??
      `AI suggestion matched ${row.category_id} (${row.subcategory}) from complaint tokens and Category Master policy rules. ${
        sensitive
          ? 'Mandatory Human Review enforced; auto-closure blocked.'
          : 'Recommended department routing & SLA priority.'
      }`,
    agent_steps: ENABLE_BACKEND_API ? (row.timeline_events ?? []).map(event => ({
      step: event.title, actor: event.actor, summary: event.detail, status: 'done' as const, latency_ms: 0,
    })) : [
      {
        step: '1. Multilingual Intake & PII Scrubbing',
        actor: 'Intake Agent',
        summary: identityHiding
          ? 'Identity-hiding policy active; complainant PII encrypted/redacted.'
          : 'Standard contact tokens masked before downstream classification.',
        latency_ms: 140,
        status: 'done',
      },
      {
        step: '2. Category Master Triage & Policy Check',
        actor: 'Classifier & Policy Gate',
        summary: `Suggested ${row.category_id} (${row.subcategory}) • SLA ${row.sla_days}d • Sensitive=${String(sensitive)}.`,
        latency_ms: 210,
        status: 'done',
      },
      {
        step: '3. Historical Evidence & Cluster Lookup',
        actor: 'Retrieval Agent',
        summary: `Retrieved ${similar.length} synthetic historical precedent(s) as supporting evidence.`,
        latency_ms: 185,
        status: 'done',
      },
      {
        step: '4. Human Officer Oversight & Closure Gate',
        actor: sensitive ? 'Mandatory Human Queue' : 'Officer + Citizen Confirmation',
        summary: sensitive
          ? 'Auto-resolution disabled by Category Master policy.'
          : 'Officer resolution followed by Citizen Closure Confirmation Gate.',
        latency_ms: 0,
        status: sensitive ? 'gated' : 'done',
      },
    ],
    similar_cases: similar.map(({ row: sim, score }) => ({
      grievance_id: sim.grievance_id,
      similarity_score: score,
      category_id: sim.category_id,
      subcategory: sim.subcategory,
      status: sim.status,
      resolution_text: sim.resolution_text || 'Pending resolution.',
      broad_location_taluka: sim.broad_location_taluka,
    })),
  };
}

export function getEvalMetrics(): EvaluationMetrics {
  const all = buildUnifiedCases();
  const incidents = readIncidents();
  const done = all.filter(r => r.resolution_date);
  const elapsed = (r: HistoryCaseRow) => (Date.parse(r.resolution_date!) - Date.parse(r.submission_date)) / 86400000;
  const base = ENABLE_BACKEND_API ? {
    totalCases: 0, openCases: 0, resolvedOrClosed: 0, sensitiveCases: 0, sensitiveAiAutoClosedCount: 0,
    avgResolutionDays: done.length ? Math.round(done.reduce((sum, row) => sum + elapsed(row), 0) / done.length) : 0,
    slaWithinTargetPct: done.length ? Math.round(100 * done.filter(r => elapsed(r) <= r.sla_days).length / done.length) : 0,
  } : SEED_AGGREGATES.evalBaselines;
  const seedIds = new Set(ENABLE_BACKEND_API ? [] : RAW_HISTORY.map((r) => r.grievance_id.toUpperCase()));
  const extraLive = ENABLE_BACKEND_API ? all : all.filter((r) => !seedIds.has(r.grievance_id.toUpperCase()));

  const isOpenStatus = (status: CaseStatus) =>
    status === 'Submitted' ||
    status === 'Received' ||
    status === 'Assigned' ||
    status === 'In Progress' ||
    status === 'Reopened';

  const extraOpen = extraLive.filter((r) => isOpenStatus(r.status)).length;
  const extraClosed = extraLive.filter(
    (r) => r.status === 'Resolved' || r.status === 'Closed'
  ).length;
  const extraSensitive = extraLive.filter((r) => r.sensitive).length;
  const extraSensitiveAi = extraLive.filter((r) => r.sensitive && r.ai_auto_closed).length;

  const sensitiveAiAutoClosed = base.sensitiveAiAutoClosedCount + extraSensitiveAi;

  return {
    total_cases: base.totalCases + extraLive.length,
    open_cases: base.openCases + extraOpen,
    resolved_or_closed: base.resolvedOrClosed + extraClosed,
    sensitive_cases: base.sensitiveCases + extraSensitive,
    sensitive_ai_auto_closed_count: sensitiveAiAutoClosed,
    human_review_compliance_pct: sensitiveAiAutoClosed === 0 ? 100 : 0,
    avg_resolution_days: base.avgResolutionDays,
    sla_within_target_pct: base.slaWithinTargetPct,
    active_incidents_count: incidents.filter(
      (i) => i.status !== 'Split' && i.status !== 'Resolved'
    ).length,
    category_accuracy_demo_pct: ENABLE_BACKEND_API ? 0 : 94.2,
    priority_precision_demo_pct: ENABLE_BACKEND_API ? 0 : 91.8,
    data_origin_note: ENABLE_BACKEND_API ? 'Portal database' :
      'Aggregated from Nanded civic records + active session scenarios (Policy SLA values).',
  };
}

export function resetDemoData(): void {
  memoryOverrides = null;
  memoryIncidents = null;
  memoryProposals = null;
  memoryAuditLog = null;
  try {
    localStorage.removeItem(OVERRIDES_STORAGE_KEY);
    localStorage.removeItem(INCIDENTS_STORAGE_KEY);
    localStorage.removeItem(AUDIT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  resetDemoClock();
}
