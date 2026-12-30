import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import type { Prisma } from '@prisma/client';
import { prisma } from './db';
import { calculateDueDate } from './policyAgent';

export type Row = Record<string, string>;
export type Snapshot = { version: string; categories: Row[]; departments: Row[]; rules: Row[]; fields: Row[] };
export type Answers = Record<string, string | number | boolean>;
export class InvalidPolicy extends Error {}
export const badMasters = ['duplicate_id', 'unknown_department', 'unknown_field', 'unsafe_closure'];
const root = path.join(process.cwd(), 'datasets');

async function csv(file: string): Promise<Row[]> {
  try {
    return parse(await readFile(path.join(root, file), 'utf8'), {
      bom: true, trim: true, skip_empty_lines: true,
      columns: (headers: string[]) => {
        if (new Set(headers).size !== headers.length) throw new Error();
        return headers;
      },
    });
  } catch (error) {
    throw new InvalidPolicy(file + ': missing or malformed CSV at row ' + ((error as {lines?: number}).lines ?? 1));
  }
}

const positive = (s: string) => /^[1-9]\d*$/.test(s) && Number.isSafeInteger(+s) && +s <= 1000000;
function check(rows: Row[], file: string, key: (r: Row) => string, validate: (r: Row, fail: (cause: string) => never) => void) {
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const fail = (cause: string): never => { throw new InvalidPolicy(file + '.csv row ' + (i + 2) + ': ' + cause); };
    const id = key(r);
    if (!id || seen.has(id)) fail('missing or duplicate key');
    seen.add(id);
    validate(r, fail);
  });
  return seen;
}

export async function loadSnapshot(version: string, bad?: string): Promise<Snapshot> {
  if (!/^V[1-4]$/.test(version) || (bad !== undefined && (version !== 'V3' || !badMasters.includes(bad))))
    throw new InvalidPolicy('Unknown snapshot or test');
  const v = Number(version[1]);
  // Substitute one bad master in memory, never edit the supplied folders.
  const [categories, departments, rules, fields] = await Promise.all([
    csv(v === 1 ? 'grievance_category_master-BBrN-qEO.csv' : bad ? 'invalid_V3/' + bad + '.csv' : version + '/grievance_category_master.csv'),
    csv(v === 1 ? 'department_directory-CyhHxWN9.csv' : version + '/department_directory.csv'),
    v === 1 ? [] : csv(version + '/local_rules.csv'),
    v === 1 ? [] : csv(version + '/fields.csv'),
  ]);
  const depts = check(departments, 'department_directory', r => r.department_id, (r, fail) => {
    if (!/^D\d{3}$/.test(r.department_id) || !r.department_name || r.is_real_contact !== 'False' ||
        r.mock_webhook_id !== 'MOCK-WEBHOOK-' + r.department_id || !r.contact_email_demo?.endsWith('.invalid')) fail('invalid mock department');
  });
  const ids = check(fields, 'fields', r => r.field_id, (r, fail) => {
    const c = r.constraint;
    if (!r.prompt || !/^[a-z][a-z_]*$/.test(r.field_id) || !(
      (['text','boolean'].includes(r.type) && c === '') ||
      (r.type === 'integer' && /^-?\d+\.\.-?\d+$/.test(c) && +c.split('..')[0] <= +c.split('..')[1]) ||
      (r.type === 'enum' && c?.includes('|') && c.split('|').every(Boolean))
    )) fail('invalid field type or constraint');
  });
  const cats = check(categories, 'grievance_category_master', r => r.category_id, (r, fail) => {
    if (!/^C\d{3}$/.test(r.category_id) || !r.category || !r.subcategory || !r.default_assignee ||
        !['LOW','MEDIUM','HIGH','CRITICAL'].includes(r.default_priority)) fail('invalid category');
    if (!depts.has(r.responsible_department_id)) fail('unknown department');
    if (!positive(r.sla_days)) fail('invalid SLA');
    if (![r.sensitive, r.identity_hiding, r.auto_resolution_allowed].every(x => ['True','False'].includes(x))) fail('invalid boolean');
    if ((r.sensitive === 'True' || r.identity_hiding === 'True') && r.auto_resolution_allowed === 'True') fail('unsafe closure of protected category');
    if (v >= 2 && !r.required_fields?.split('|').every(id => ids.has(id))) fail('unknown field');
    if (v >= 3 && !['officer_note','before_after'].includes(r.evidence_mode)) fail('invalid evidence mode');
    if (v >= 4 && (r.escalation_hours?.split('|').length !== 2 || !r.escalation_hours.split('|').every(positive))) fail('invalid escalation hours');
  });
  const locations = new Set(departments[0]?.jurisdiction_mapping?.split(': ')[1]?.split('; '));
  check(rules, 'local_rules', r => r.category_id + ':' + r.taluka, (r, fail) => {
    if (!cats.has(r.category_id) || !depts.has(r.department_id) || !locations.has(r.taluka)) fail('unknown category, department or taluka');
    if (!positive(r.sla_days) || !['True','False'].includes(r.require_review)) fail('invalid SLA or review flag');
  });
  if (v > 1 && (!Array.from({ length: 20 + v * 10 }, (_, i) => 'C' + String(i + 1).padStart(3, '0')).every(id => cats.has(id)) ||
      !Array.from({ length: 28 }, (_, i) => 'D' + String(i + 1).padStart(3, '0')).every(id => depts.has(id))))
    throw new InvalidPolicy('Missing required category or department ID');
  if (v > 1 && (cats.size !== 20 + v * 10 || depts.size !== 28 || rules.length !== cats.size * 4 || ids.size !== v * 2))
    throw new InvalidPolicy('Incomplete replacement snapshot');
  return { version, categories, departments, rules, fields };
}

let initial: Promise<Snapshot> | undefined;
export const originalPolicy = () => initial ??= loadSnapshot('V1');
let cached: { id: number; snapshot: Snapshot } | undefined;
export async function activePolicy(db: Pick<Prisma.TransactionClient, 'policyLog'> = prisma): Promise<Snapshot> {
  if (!process.env.DATABASE_URL) return originalPolicy();
  const head = await db.policyLog.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
  if (!head) return originalPolicy();
  if (cached?.id === head.id) return cached.snapshot;
  const log = await db.policyLog.findUniqueOrThrow({ where: head });
  const snapshot = log.snapshot as unknown as Snapshot;
  cached = { id: head.id, snapshot };
  return snapshot;
}

// The application's three private extensions collide with official V2+ IDs.
export function allegationId(snapshot: Snapshot, id: string) {
  if (id === 'C033' && snapshot.version === 'V4') return 'C060';
  return snapshot.version === 'V1' ? id : 'P' + id.slice(1);
}
// Application safeguards, not rows from another replacement policy.
const privateCategories: Row[] = [
  { category_id: 'P031', subcategory: 'Corruption and bribery', sla_days: '2', default_priority: 'CRITICAL' },
  { category_id: 'P032', subcategory: 'Misconduct by public officials', sla_days: '2', default_priority: 'HIGH' },
  { category_id: 'P033', subcategory: 'Retaliation against complainants', sla_days: '1', default_priority: 'CRITICAL' },
].map(row => ({
  ...row, category: 'Integrity and Accountability', responsible_department_id: 'D020',
  responsible_department: 'District Grievance Coordination Cell', default_assignee: 'Protected Case Reviewer (Demo)',
  sensitive: 'True', identity_hiding: 'True', auto_resolution_allowed: 'False',
  policy_note: 'Protected review only; mandatory human review; never auto-close; provisional routing pending formal authority approval.',
}));

export async function categoryRows(snapshot: Snapshot) {
  if (snapshot.version === 'V1') return snapshot.categories;
  return [...snapshot.categories, ...privateCategories];
}

export function isFieldAnswerValid(field: Row, value: unknown) {
  switch (field.type) {
    case 'boolean': return typeof value === 'boolean';
    case 'text': return typeof value === 'string' && !!value.trim();
    case 'enum': return typeof value === 'string' && field.constraint.split('|').includes(value);
    case 'integer': {
      const [min, max] = field.constraint.split('..').map(Number);
      return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
    }
    default: return false;
  }
}

export function evaluatePolicy(s: Snapshot, c: Row, taluka: string, submitted: Date, answers: Answers = {}) {
  const rule = s.rules.find(r => r.category_id === c.category_id && r.taluka === taluka);
  const departmentId = rule?.department_id ?? c.responsible_department_id;
  const dept = s.departments.find(d => d.department_id === departmentId)!;
  const slaDays = Number(rule?.sla_days ?? c.sla_days);
  const protect = c.sensitive === 'True' || c.identity_hiding === 'True';
  const questions = c.required_fields
    ? c.required_fields.split('|').map(id => s.fields.find(f => f.field_id === id)).filter((f): f is Row => Boolean(f))
    : [];
  const missing = questions.filter(f => !Object.hasOwn(answers, f.field_id)).map(f => f.field_id);
  const invalid = questions.filter(f => Object.hasOwn(answers, f.field_id) && !isFieldAnswerValid(f, answers[f.field_id])).map(f => f.field_id);
  return {
    version: s.version, departmentId, department: dept.department_name, webhook: dept.mock_webhook_id,
    owner: rule ? dept.department_name + ' - Duty Officer (Demo)' : c.default_assignee,
    slaDays, dueAt: calculateDueDate(submitted, slaDays), protect,
    review: protect || c.auto_resolution_allowed === 'False' || rule?.require_review === 'True',
    questions, missing, invalid, evidence: c.evidence_mode ?? 'original',
    hours: (c.escalation_hours ?? '24|12').split('|').map(Number),
  };
}

export function policyDetails(p: ReturnType<typeof evaluatePolicy>) {
  return { policy_version: p.version, policy_review: p.review, policy_category_unavailable: false, policy_owner: p.owner,
    policy_deadline: p.dueAt.toISOString(), mock_webhook: p.webhook, evidence_mode: p.evidence,
    escalation_hours: p.hours, missing_fields: p.missing, invalid_fields: p.invalid,
    follow_up: p.questions.filter(q => [...p.missing, ...p.invalid].includes(q.field_id)) };
}
