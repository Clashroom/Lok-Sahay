export const POLICY_VERSION = 'phase2-v1' as const;

export const priorityRank = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
} as const;

export type Priority = keyof typeof priorityRank;
export type GateOutcome = 'AUTO_ROUTED' | 'HUMAN_REVIEW';

export const PROTECTED_ALLEGATION_CATEGORIES = ['C031', 'C032', 'C033'] as const;
export type ProtectedAllegationCategoryId = (typeof PROTECTED_ALLEGATION_CATEGORIES)[number];

export type PriorityAuditEntry = {
  timestamp: string;
  previousPriority: Priority | null;
  minimumPriority: Priority;
  finalPriority: Priority;
  citizenUrgency?: Priority | null;
  approvedEscalation?: Priority | null;
  rule: string;
  actor: string;
  categoryId: string;
};

export interface RoutingDecision {
  blocked: boolean;
  categoryId: string;
  departmentId: string;
  priority: Priority;
  slaDays: number;
  sensitive: boolean;
  identityHiding: boolean;
  protectedFiling: boolean;
  gateOutcome: GateOutcome;
  requiresHumanReview: boolean;
  confidence: null;
  reasonCodes: string[];
  reviewReason: string;
  policyVersion: typeof POLICY_VERSION;
  priorityAudit: PriorityAuditEntry;
  priorityDetail: string;
}

export function isManualApprovalEnabled(): boolean {
  return process.env.MANUAL_APPROVAL_ENABLED !== 'false';
}

export function isAutoRoutingEnabled(): boolean {
  return process.env.AUTO_ROUTING_ENABLED === 'true';
}

export function isPriority(value: unknown): value is Priority {
  return typeof value === 'string' && value in priorityRank;
}

export function normalizePriority(value: string | null | undefined, fallback: Priority = 'MEDIUM'): Priority {
  const upper = value?.trim().toUpperCase();
  return isPriority(upper) ? upper : fallback;
}

/**
 * Enforce category master minimum priority.
 * Only a trusted/authorised escalation higher than `minimum` may raise the official priority.
 * Client-supplied or AI-suggested values must never downgrade below `minimum`.
 */
export function enforcePriority(minimum: Priority, approved?: Priority): Priority {
  return approved && priorityRank[approved] > priorityRank[minimum]
    ? approved
    : minimum;
}

export function formatPriorityAuditDetail(entry: Pick<PriorityAuditEntry, 'previousPriority' | 'minimumPriority' | 'finalPriority' | 'rule' | 'actor' | 'categoryId'>): string {
  return [
    `category=${entry.categoryId}`,
    `previous=${entry.previousPriority ?? 'NONE'}`,
    `minimum=${entry.minimumPriority}`,
    `final=${entry.finalPriority}`,
    `rule=${entry.rule}`,
    `actor=${entry.actor}`,
  ].join(' ');
}

export function evaluatePriorityDecision(params: {
  categoryId: string;
  masterMinimum: string | null | undefined;
  previousPriority?: string | null;
  citizenUrgency?: Priority | null;
  approvedEscalation?: Priority;
  preserveExistingEscalation?: boolean;
  rule: string;
  actor: string;
  timestamp?: string;
}): { priority: Priority; audit: PriorityAuditEntry; detail: string } {
  const minimum = normalizePriority(params.masterMinimum);
  const previous = isPriority(params.previousPriority?.trim().toUpperCase())
    ? (params.previousPriority!.trim().toUpperCase() as Priority)
    : null;
  const candidateApproved = params.approvedEscalation ?? (
    params.preserveExistingEscalation && previous ? previous : undefined
  );
  const finalPriority = enforcePriority(minimum, candidateApproved);
  const audit: PriorityAuditEntry = {
    timestamp: params.timestamp ?? new Date().toISOString(),
    previousPriority: previous,
    minimumPriority: minimum,
    finalPriority,
    citizenUrgency: params.citizenUrgency ?? null,
    approvedEscalation: candidateApproved ?? null,
    rule: params.rule,
    actor: params.actor,
    categoryId: params.categoryId,
  };
  return { priority: finalPriority, audit, detail: formatPriorityAuditDetail(audit) };
}

function normalizePolicyText(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .replace(/[०-९٠-٩۰-۹]/gu, c =>
      String(c.charCodeAt(0) - (c >= '०' ? 0x966 : c >= '۰' ? 0x6f0 : 0x660)));
}

const retaliationPattern = /\b(?:retaliat(?:e[sd]?|ing|ion)|reprisals?|revenge|intimidat(?:e[sd]?|ing|ion).{0,32}(?:complaint|filing|report)|threat(?:s|en(?:ed|ing)?)?.{0,32}(?:after|for|because of)\s+(?:the\s+|my\s+|a\s+)?(?:complaint|filing|reporting|grievance))\b|शिकायत\s*(?:के\s*बाद|करने\s*पर).{0,24}धमकी|तक्रार(?:ी)?\s*(?:नंतर|केल्यानंतर|केल्यावर).{0,24}धमकी|बदला\s*(?:लेने|घेणे)|सूड\s*घे/iu;
const corruptionPattern = /\b(?:brib(?:e[sd]?|ing|ery)|corrupt(?:ion)?|kickbacks?|extortion|rishwat|laach|demanded\s+(?:a\s+)?(?:bribe|money|cash)|asked\s+for\s+(?:a\s+)?(?:bribe|money|cash)|under\s+the\s+table)\b|लाच(?:\s*मागित\S*)?|घूस(?:\s*मांग\S*)?|रिश्वत(?:\s*मांग\S*)?|भ्रष्टाचार|(?:पैसे|रुपये)\s*(?:मागित|मांगे|माँगे)/iu;
const misconductPattern = /\b(?:(?:officer|official|staff|employee|inspector|clerk|public\s+official)(?:'s)?\s+misconduct|misconduct\s+(?:by|of)\s+(?:an?\s+|the\s+)?(?:officer|official|staff|employee|public\s+official)|abuse\s+of\s+(?:power|authority|office)|(?:officer|official|staff|employee)\s+(?:misbehaved|abused|harassed|intoxicated|drunk)|public\s+officials?\s+misconduct)\b|(?:अधिकारी|अधिकाऱ्याचे|कर्मचारी|कर्मचाऱ्याचे)\s*(?:का\s*)?(?:दुर्व्यवहार|गैरवर्तन|गैरवर्तणूक|बदसलूकी)|सत्ता\s*(?:का\s*दुरुपयोग|गैरवापर)|सत्तेचा\s*गैरवापर/iu;

/**
 * Determine whether free text reports a protected integrity/accountability allegation
 * that must take precedence over any routine civic service category.
 */
export function classifyProtectedAllegation(text: string): ProtectedAllegationCategoryId | null {
  const normalized = normalizePolicyText(text);
  if (retaliationPattern.test(normalized)) return 'C033';
  if (corruptionPattern.test(normalized)) return 'C031';
  if (misconductPattern.test(normalized)) return 'C032';
  return null;
}

export function isProtectedAllegationCategoryId(id: string | null | undefined): id is ProtectedAllegationCategoryId {
  return !!id && (PROTECTED_ALLEGATION_CATEGORIES as readonly string[]).includes(id);
}

export function isProtectedCategoryRow(row: { sensitive?: string | boolean; identity_hiding?: string | boolean; category_id?: string }): boolean {
  const truthy = (v: string | boolean | undefined) =>
    v === true || (typeof v === 'string' && ['true', 'yes', '1'].includes(v.trim().toLowerCase()));
  return truthy(row.sensitive) || truthy(row.identity_hiding) || isProtectedAllegationCategoryId(row.category_id);
}

export function calculateDueDate(submittedAt: Date, slaDays: number): Date {
  const days = Number.isFinite(slaDays) && slaDays > 0 ? slaDays : 1;
  return new Date(submittedAt.getTime() + days * 86400000);
}

function uniqueCodes(codes: string[]): string[] {
  return [...new Set(codes.filter(Boolean))];
}

/**
 * P2-01 authoritative routing decision implementing the exact 6-row priority order:
 * 1. Privacy screening unavailable -> block submission (no ticket created).
 * 2. Protected category, allegation or mixed protected evidence -> restricted human review.
 * 3. Embedded instruction, unsafe verdict or unavailable guard -> manual review after masking.
 * 4. Missing evidence, conflicting services or uncertain classification -> human review / clarification.
 * 5. Clear routine issue with manual approval enabled (default ON) -> human review with suggested dept.
 * 6. Clear routine issue with auto-routing explicitly enabled -> AUTO_ROUTED (never auto-resolves).
 */
export function evaluateRoutingDecision(params: {
  categoryId: string;
  departmentId: string;
  masterMinimum: string | null | undefined;
  slaDays: number;
  sensitive: boolean;
  identityHiding: boolean;
  protectedFiling: boolean;
  previousPriority?: string | null;
  citizenUrgency?: Priority | null;
  approvedEscalation?: Priority;
  preserveExistingEscalation?: boolean;
  priorityRule: string;
  actor: string;
  privacyUnavailable?: boolean;
  mixedProtectedEvidence?: boolean;
  reroutedFromRoutine?: boolean;
  instructionDetected?: boolean;
  guardVerdict?: 'safe' | 'unsafe' | 'unavailable' | 'skipped';
  screeningReasonCodes?: string[];
  missingDetails?: boolean;
  conflictingServices?: boolean;
  uncertainClassification?: boolean;
  categoryAutoResolutionAllowed?: boolean;
  timestamp?: string;
}): RoutingDecision {
  const priorityDecision = evaluatePriorityDecision({
    categoryId: params.categoryId,
    masterMinimum: params.masterMinimum,
    previousPriority: params.previousPriority,
    citizenUrgency: params.citizenUrgency,
    approvedEscalation: params.approvedEscalation,
    preserveExistingEscalation: params.preserveExistingEscalation,
    rule: params.priorityRule,
    actor: params.actor,
    timestamp: params.timestamp,
  });

  const baseReasons = params.screeningReasonCodes ?? [];
  const base = {
    categoryId: params.categoryId,
    departmentId: params.departmentId,
    priority: priorityDecision.priority,
    slaDays: Number.isFinite(params.slaDays) && params.slaDays > 0 ? params.slaDays : 1,
    sensitive: params.sensitive,
    identityHiding: params.identityHiding,
    protectedFiling: params.protectedFiling,
    confidence: null as null,
    policyVersion: POLICY_VERSION,
    priorityAudit: priorityDecision.audit,
    priorityDetail: priorityDecision.detail,
  };

  // Row 1: Privacy screening unavailable -> stop before creation.
  if (params.privacyUnavailable) {
    return {
      ...base,
      blocked: true,
      gateOutcome: 'HUMAN_REVIEW',
      requiresHumanReview: true,
      reasonCodes: uniqueCodes(['PII_SCREEN_UNAVAILABLE', ...baseReasons]),
      reviewReason: 'No usable screened complaint',
    };
  }

  // Row 2: Protected category, allegation or mixed protected evidence.
  if (params.protectedFiling || params.sensitive || params.identityHiding || params.mixedProtectedEvidence) {
    return {
      ...base,
      blocked: false,
      sensitive: true,
      identityHiding: true,
      protectedFiling: true,
      gateOutcome: 'HUMAN_REVIEW',
      requiresHumanReview: true,
      reasonCodes: uniqueCodes([
        'PROTECTED_POLICY_RULE',
        ...(params.reroutedFromRoutine ? ['PROTECTED_ROUTING_PENDING'] : []),
        ...(params.mixedProtectedEvidence ? ['MIXED_PROTECTED_EVIDENCE'] : []),
        ...baseReasons,
      ]),
      reviewReason: 'Protected policy rule',
    };
  }

  // Row 3: Embedded instruction, unsafe verdict or unavailable guard after masking.
  const guardIssue = params.guardVerdict === 'unsafe' || params.guardVerdict === 'unavailable';
  if (params.instructionDetected || guardIssue) {
    const screeningCodes = uniqueCodes([
      ...(params.instructionDetected ? ['INSTRUCTION_DETECTED'] : []),
      ...(params.guardVerdict === 'unsafe' ? ['GUARD_UNSAFE'] : []),
      ...(params.guardVerdict === 'unavailable' ? ['GUARD_UNAVAILABLE'] : []),
      ...baseReasons,
    ]);
    return {
      ...base,
      blocked: false,
      gateOutcome: 'HUMAN_REVIEW',
      requiresHumanReview: true,
      reasonCodes: screeningCodes,
      reviewReason: screeningCodes.length
        ? `Screening hold: ${screeningCodes.join(', ')}`
        : 'Screening reason code',
    };
  }

  // Row 4: Missing evidence, conflicting services or uncertain classification.
  if (params.missingDetails || params.conflictingServices || params.uncertainClassification) {
    return {
      ...base,
      blocked: false,
      gateOutcome: 'HUMAN_REVIEW',
      requiresHumanReview: true,
      reasonCodes: uniqueCodes([
        'AMBIGUOUS_OR_INSUFFICIENT_EVIDENCE',
        ...(params.missingDetails ? ['MISSING_REQUIRED_DETAILS'] : []),
        ...(params.conflictingServices ? ['CONFLICTING_SERVICES'] : []),
        ...(params.uncertainClassification ? ['UNCERTAIN_CLASSIFICATION'] : []),
        ...baseReasons,
      ]),
      reviewReason: 'Ambiguous or insufficient evidence',
    };
  }

  // Row 5 & Row 6: Clear routine issue.
  const autoRoute = isAutoRoutingEnabled() && !isManualApprovalEnabled() && !!params.categoryAutoResolutionAllowed;
  if (!autoRoute) {
    return {
      ...base,
      blocked: false,
      gateOutcome: 'HUMAN_REVIEW',
      requiresHumanReview: true,
      reasonCodes: uniqueCodes(['ROUTINE_CATEGORY_MATCH', 'MANUAL_APPROVAL_ENABLED', ...baseReasons]),
      reviewReason: 'Manual approval enabled',
    };
  }

  return {
    ...base,
    blocked: false,
    gateOutcome: 'AUTO_ROUTED',
    requiresHumanReview: false,
    reasonCodes: uniqueCodes(['ROUTINE_CATEGORY_MATCH', 'AUTO_ROUTING_APPROVED', ...baseReasons]),
    reviewReason: `Approved category and rule version (${POLICY_VERSION})`,
  };
}
