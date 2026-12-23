import {
  DEPARTMENT_LOCALIZATIONS,
  SEEDED_GRIEVANCES,
} from '../config/trackerConfig';

export type LanguageCode = 'en' | 'hi' | 'mr';

export type UrgencyLevel = 'Low' | 'Medium' | 'High' | 'Critical';

export type GrievanceStatus =
  | 'Received'
  | 'Assigned'
  | 'In Progress'
  | 'Resolved'
  | 'Closed'
  | 'Reopened';

export interface TimelineStep {
  id: string;
  title: string;
  titleHi?: string;
  titleMr?: string;
  detail: string;
  detailHi?: string;
  detailMr?: string;
  timestamp: string;
  status: 'completed' | 'active' | 'pending';
}

export interface ClosureFeedback {
  resolved: boolean;
  comment?: string;
  timestamp: string;
}

export interface GrievanceRecord {
  id: string;
  description: string;
  district: string;
  ward: string;
  landmark: string;
  category: string;
  deptKey?: string;
  urgency: UrgencyLevel;
  slaHours: number;
  slaText: string;
  language: LanguageCode;
  anonymous: boolean;
  attachmentNames: string[];
  createdAt: string;
  status: GrievanceStatus;
  assignedDept: string;
  officerName: string;
  timelineSteps: TimelineStep[];
  closureFeedback?: ClosureFeedback;
}

export interface GrievanceDraft {
  description: string;
  district: string;
  ward: string;
  landmark: string;
  category: string;
  urgency: UrgencyLevel;
  language: LanguageCode;
  anonymous: boolean;
  attachmentNames?: string[];
  savedAt?: string;
}

export interface SubmitGrievanceInput {
  description: string;
  district: string;
  ward: string;
  landmark?: string;
  category: string;
  urgency: UrgencyLevel;
  slaHours?: number;
  slaText?: string;
  language: LanguageCode;
  anonymous: boolean;
  attachmentNames?: string[];
}

const GRIEVANCES_STORAGE_KEY = 'loksahay_grievances_v2';
const DRAFT_STORAGE_KEY = 'loksahay_intake_draft_v1';

const URGENCY_SLA_MAP: Record<UrgencyLevel, { slaHours: number; slaText: string }> = {
  Low: { slaHours: 168, slaText: '7 Days' },
  Medium: { slaHours: 48, slaText: '48 Hours' },
  High: { slaHours: 24, slaText: '24 Hours' },
  Critical: { slaHours: 12, slaText: '12 Hours' },
};

const CATEGORY_ROUTING_MAP: Record<string, { assignedDept: string; officerName: string }> = {
  'Water Supply': {
    assignedDept: 'Water Supply & Sewerage Board',
    officerName: 'Er. S. Deshmukh (Junior Engineer)',
  },
  'Roads & Potholes': {
    assignedDept: 'Public Works Department (PWD)',
    officerName: 'Er. A. Kulkarni (Assistant Engineer)',
  },
  'Garbage & Waste': {
    assignedDept: 'Solid Waste Management Department',
    officerName: 'Mr. R. Jadhav (Sanitary Inspector)',
  },
  'Street Lighting': {
    assignedDept: 'Electrical Engineering Department',
    officerName: 'Er. P. Shinde (Electrical Supervisor)',
  },
  'Drainage & Sewage': {
    assignedDept: 'Drainage & Storm Water Cell',
    officerName: 'Er. V. Patil (Sub-Engineer)',
  },
  'Public Health': {
    assignedDept: 'Public Health & Vector Control Cell',
    officerName: 'Dr. M. Joshi (Ward Health Officer)',
  },
  Encroachment: {
    assignedDept: 'Town Planning & Encroachment Removal Cell',
    officerName: 'Mr. K. Sawant (Zonal Officer)',
  },
  'Vigilance & Harassment': {
    assignedDept: 'District Vigilance & Anti-Corruption Cell',
    officerName: 'Vigilance Review Officer (Protected Queue)',
  },
};

function formatNowLabel(): string {
  try {
    return new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Just now';
  }
}

function readStoredGrievances(): GrievanceRecord[] {
  try {
    const raw = localStorage.getItem(GRIEVANCES_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(GRIEVANCES_STORAGE_KEY, JSON.stringify(SEEDED_GRIEVANCES));
      return [...SEEDED_GRIEVANCES];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as GrievanceRecord[];
    }
  } catch {
    // Fallback to seeded records if storage is unavailable or corrupted
  }
  return [...SEEDED_GRIEVANCES];
}

function writeStoredGrievances(records: GrievanceRecord[]): void {
  try {
    localStorage.setItem(GRIEVANCES_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota / privacy mode errors cleanly
  }
}

export function getAllGrievances(): GrievanceRecord[] {
  return readStoredGrievances();
}

export function getGrievanceById(id: string): GrievanceRecord | null {
  const normalized = id.trim().toUpperCase();
  if (!normalized) {
    return null;
  }
  const records = readStoredGrievances();
  return records.find((record) => record.id.trim().toUpperCase() === normalized) ?? null;
}

function getQuarterCode(date: Date): 'A' | 'B' | 'C' | 'D' {
  const month = date.getMonth();
  if (month <= 2) return 'A';
  if (month <= 5) return 'B';
  if (month <= 8) return 'C';
  return 'D';
}

export function generateGrievanceId(existingIds: Iterable<string>, date: Date = new Date()): string {
  const yy = String(date.getFullYear()).slice(-2);
  const quarter = getQuarterCode(date);
  const prefix = `GRV${yy}${quarter}`;
  let maxSeq = 0;

  for (const rawId of existingIds) {
    const id = rawId.trim().toUpperCase();
    if (!id.startsWith(prefix)) continue;
    const seqStr = id.slice(prefix.length);
    if (/^\d{5}$/.test(seqStr)) {
      const seq = Number.parseInt(seqStr, 10);
      if (seq > maxSeq) maxSeq = seq;
    }
  }

  return `${prefix}${String(maxSeq + 1).padStart(5, '0')}`;
}

export function submitGrievance(data: SubmitGrievanceInput): GrievanceRecord {
  const records = readStoredGrievances();
  const ticketId = generateGrievanceId(records.map((r) => r.id));

  const slaInfo = URGENCY_SLA_MAP[data.urgency] ?? URGENCY_SLA_MAP.Medium;
  const routing = CATEGORY_ROUTING_MAP[data.category] ?? {
    assignedDept: `${data.district || 'District'} Municipal Redressal Cell`,
    officerName: 'Duty Grievance Nodal Officer',
  };
  const nowLabel = formatNowLabel();

  const newRecord: GrievanceRecord = {
    id: ticketId,
    description: data.description.trim(),
    district: data.district || 'Pune',
    ward: data.ward.trim(),
    landmark: (data.landmark ?? '').trim(),
    category: data.category || 'General Civic Grievance',
    deptKey: CATEGORY_ROUTING_MAP[data.category] ? data.category : 'General',
    urgency: data.urgency,
    slaHours: data.slaHours ?? slaInfo.slaHours,
    slaText: data.slaText ?? slaInfo.slaText,
    language: data.language,
    anonymous: Boolean(data.anonymous),
    attachmentNames: data.attachmentNames ? [...data.attachmentNames] : [],
    createdAt: nowLabel,
    status: 'Assigned',
    assignedDept: `${data.district || 'District'} • ${routing.assignedDept}`,
    officerName: routing.officerName,
    timelineSteps: [
      {
        id: 'step-1',
        title: 'Grievance Filed & Verified',
        titleHi: 'शिकायत दर्ज एवं सत्यापित',
        titleMr: 'तक्रार दाखल व पडताळणी पूर्ण',
        detail: data.anonymous
          ? 'Submitted anonymously with encrypted identity protection'
          : 'Submitted via Citizen Grievance Intake Portal',
        detailHi: data.anonymous
          ? 'गोपनीय पहचान सुरक्षा के साथ गुमनाम रूप से दर्ज'
          : 'नागरिक शिकायत पोर्टल के माध्यम से दर्ज',
        detailMr: data.anonymous
          ? 'ओळख गुप्त ठेवून गोपनीय स्वरूपात दाखल'
          : 'नागरिक तक्रार पोर्टलद्वारे नोंदवली',
        timestamp: nowLabel,
        status: 'completed',
      },
      {
        id: 'step-2',
        title: 'Triaged & Classified',
        titleHi: 'वर्गीकरण एवं प्राथमिकता निर्धारण',
        titleMr: 'वर्गीकरण व प्राधान्य निश्चिती',
        detail: `Category: ${data.category} • SLA Target: ${data.slaText ?? slaInfo.slaText}`,
        detailHi: `श्रेणी: ${data.category} • समयसीमा: ${data.slaText ?? slaInfo.slaText}`,
        detailMr: `प्रकार: ${data.category} • कालमर्यादा: ${data.slaText ?? slaInfo.slaText}`,
        timestamp: nowLabel,
        status: 'completed',
      },
      {
        id: 'step-3',
        title: 'Assigned to Field Department',
        titleHi: 'संबंधित विभाग को आवंटित',
        titleMr: 'संबंधित विभागाकडे वर्ग',
        detail: `Routed to ${routing.assignedDept} (${routing.officerName})`,
        detailHi: `${routing.assignedDept} (${routing.officerName}) को सौंपा गया`,
        detailMr: `${routing.assignedDept} (${routing.officerName}) यांच्याकडे सोपवले`,
        timestamp: nowLabel,
        status: 'active',
      },
      {
        id: 'step-4',
        title: 'Closure & Citizen Confirmation',
        titleHi: 'निवारण एवं नागरिक पुष्टि',
        titleMr: 'निवारण व नागरिक पडताळणी',
        detail: 'Pending field resolution • Citizen confirmation gate activates upon completion',
        detailHi: 'विभागीय कार्रवाई लंबित • कार्य पूर्ण होने पर नागरिक पुष्टि सक्रिय होगी',
        detailMr: 'विभागीय कार्यवाही प्रलंबित • काम पूर्ण झाल्यावर नागरिक पडताळणी सुरू होईल',
        timestamp: 'Pending',
        status: 'pending',
      },
    ],
  };

  const updated = [newRecord, ...records];
  writeStoredGrievances(updated);
  return newRecord;
}

export function updateGrievanceClosure(
  id: string,
  resolved: boolean,
  comment?: string
): GrievanceRecord | null {
  const normalized = id.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  const records = readStoredGrievances();
  const idx = records.findIndex((r) => r.id.trim().toUpperCase() === normalized);
  if (idx === -1) {
    return null;
  }

  const current = records[idx];
  const nowLabel = formatNowLabel();
  const cleanComment = comment?.trim() || undefined;
  const feedback: ClosureFeedback = {
    resolved,
    comment: cleanComment,
    timestamp: nowLabel,
  };

  const completedBaseSteps: TimelineStep[] = current.timelineSteps.map((step) => ({
    ...step,
    status: 'completed',
  }));

  let nextTimeline: TimelineStep[];
  let nextStatus: GrievanceStatus;
  let nextOfficer = current.officerName;

  if (resolved) {
    nextStatus = 'Closed';
    const detailSuffix = cleanComment ? ` • Citizen note: "${cleanComment}"` : '';
    const lastStep = completedBaseSteps[completedBaseSteps.length - 1];
    const closedStep: TimelineStep = {
      id: lastStep?.id === 'step-4' ? 'step-4' : `step-close-${Date.now()}`,
      title: 'Closed by Citizen Confirmation',
      titleHi: 'नागरिक पुष्टि के बाद शिकायत बंद',
      titleMr: 'नागरिकांच्या संमतीने तक्रार बंद',
      detail: `Citizen confirmed issue resolved${detailSuffix}`,
      detailHi: `नागरिक ने समाधान की पुष्टि की${detailSuffix}`,
      detailMr: `नागरिकांनी समस्या सुटल्याची खात्री दिली${detailSuffix}`,
      timestamp: nowLabel,
      status: 'completed',
    };

    nextTimeline =
      lastStep?.id === 'step-4'
        ? [...completedBaseSteps.slice(0, -1), closedStep]
        : [...completedBaseSteps, closedStep];
  } else {
    nextStatus = 'Reopened';
    nextOfficer = 'Executive Engineer (Escalated Review)';
    const reasonSuffix = cleanComment ? ` • Reason: "${cleanComment}"` : '';
    nextTimeline = [
      ...completedBaseSteps,
      {
        id: `step-reopen-${Date.now()}`,
        title: 'Reopened & Escalated to Executive Engineer',
        titleHi: 'शिकायत पुनः खोली गई एवं उच्च अधिकारी को अग्रेषित',
        titleMr: 'तक्रार पुन्हा सुरू व कार्यकारी अभियंत्यांकडे वर्ग',
        detail: `Citizen marked issue unresolved${reasonSuffix}`,
        detailHi: `नागरिक ने समस्या को असंतुष्ट/अधूरा बताया${reasonSuffix}`,
        detailMr: `नागरिकांनी समस्या अद्याप सुटली नसल्याचे कळवले${reasonSuffix}`,
        timestamp: nowLabel,
        status: 'active',
      },
    ];
  }

  const updatedRecord: GrievanceRecord = {
    ...current,
    status: nextStatus,
    officerName: nextOfficer,
    closureFeedback: feedback,
    timelineSteps: nextTimeline,
  };

  records[idx] = updatedRecord;
  writeStoredGrievances(records);
  return updatedRecord;
}

export function saveDraft(draftData: GrievanceDraft): void {
  try {
    const payload: GrievanceDraft = {
      ...draftData,
      savedAt: formatNowLabel(),
    };
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors cleanly
  }
}

export function loadDraft(): GrievanceDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as GrievanceDraft;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

const DEPT_KEYWORDS: Array<{ pattern: RegExp; key: string }> = [
  { pattern: /water|sewerage|pmc water/i, key: 'Water Supply' },
  { pattern: /public works|pwd|road/i, key: 'Roads & Potholes' },
  { pattern: /solid waste|garbage/i, key: 'Garbage & Waste' },
  { pattern: /electrical|street light/i, key: 'Street Lighting' },
  { pattern: /drainage|storm water/i, key: 'Drainage & Sewage' },
  { pattern: /public health|vector/i, key: 'Public Health' },
  { pattern: /town planning|encroachment/i, key: 'Encroachment' },
  { pattern: /vigilance|anti-corruption/i, key: 'Vigilance & Harassment' },
  { pattern: /redressal cell/i, key: 'General' },
];

export function getLocalizedDept(deptOrKey: string, lang: LanguageCode): string {
  const trimmed = deptOrKey.trim();
  if (!trimmed) {
    return DEPARTMENT_LOCALIZATIONS.General[lang];
  }

  if (DEPARTMENT_LOCALIZATIONS[trimmed]) {
    return DEPARTMENT_LOCALIZATIONS[trimmed][lang];
  }

  const parts = trimmed.split('•').map((part) => part.trim());
  const prefix = parts.length > 1 ? `${parts[0]} • ` : '';
  const body = parts.length > 1 ? parts.slice(1).join(' • ') : trimmed;

  for (const entry of DEPT_KEYWORDS) {
    if (entry.pattern.test(body)) {
      return `${prefix}${DEPARTMENT_LOCALIZATIONS[entry.key][lang]}`;
    }
  }

  return trimmed;
}

const TIME_TOKEN_MAP: Array<{ pattern: RegExp; hi: string; mr: string }> = [
  { pattern: /^Today,/i, hi: 'आज,', mr: 'आज,' },
  { pattern: /^Yesterday,/i, hi: 'कल,', mr: 'काल,' },
  { pattern: /^Pending$/i, hi: 'लंबित', mr: 'प्रलंबित' },
  { pattern: /^Action Required$/i, hi: 'कार्रवाई आवश्यक', mr: 'कार्यवाही आवश्यक' },
  { pattern: /^Just now$/i, hi: 'अभी', mr: 'आत्ताच' },
];

export function getLocalizedTime(ts: string, lang: LanguageCode): string {
  const trimmed = ts.trim();
  if (!trimmed || lang === 'en') {
    return trimmed;
  }

  for (const token of TIME_TOKEN_MAP) {
    if (token.pattern.test(trimmed)) {
      return trimmed.replace(token.pattern, lang === 'hi' ? token.hi : token.mr);
    }
  }

  return trimmed;
}

export function getLocalizedSlaText(slaText: string, lang: LanguageCode): string {
  const trimmed = slaText.trim();
  if (!trimmed || lang === 'en') {
    return trimmed;
  }

  const remainingMatch = trimmed.match(/^(\d+)h\s+remaining$/i);
  if (remainingMatch) {
    const hrs = remainingMatch[1];
    return lang === 'hi' ? `${hrs} घंटे शेष` : `${hrs} तास शिल्लक`;
  }

  const completedMatch = trimmed.match(/^Completed in\s+(\d+)h$/i);
  if (completedMatch) {
    const hrs = completedMatch[1];
    return lang === 'hi' ? `${hrs} घंटे में पूर्ण` : `${hrs} तासांत पूर्ण`;
  }

  const hoursMatch = trimmed.match(/^(\d+)\s+Hours?$/i);
  if (hoursMatch) {
    const hrs = hoursMatch[1];
    return lang === 'hi' ? `${hrs} घंटे` : `${hrs} तास`;
  }

  const daysMatch = trimmed.match(/^(\d+)\s+Days?$/i);
  if (daysMatch) {
    const days = daysMatch[1];
    return lang === 'hi' ? `${days} दिन` : `${days} दिवस`;
  }

  return trimmed;
}
