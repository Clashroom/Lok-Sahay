import { readFile } from 'node:fs/promises';
import { activePolicy, categoryRows, evaluatePolicy, type Snapshot } from './livePolicy';
import path from 'node:path';
import { parse } from 'csv-parse/sync';

type CsvRow = Record<string, string>;

const files = {
  categories: 'grievance_category_master-BBrN-qEO.csv',
  retrievalGuide: 'grievance_retrieval_guide.csv',
  departments: 'department_directory-CyhHxWN9.csv',
  history: 'mock_grievance_history-DQoWAPK0.csv',
} as const;

const dataCache = new Map<keyof typeof files, Promise<CsvRow[]>>();

export function readDataset(name: keyof typeof files): Promise<CsvRow[]> {
  if (name === 'categories') return activePolicy().then(categoryRows);
  if (name === 'departments') return activePolicy().then(s => s.departments);
  let rows = dataCache.get(name);
  if (!rows) {
    rows = readFile(path.join(process.cwd(), 'datasets', files[name]), 'utf8').then(
      (contents) => parse(contents, {
        bom: true,
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as CsvRow[],
    );
    dataCache.set(name, rows);
  }
  return rows;
}

export function parseCsvBoolean(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'true' || value?.trim().toLowerCase() === 'yes' || value === '1';
}

export async function policyCategories(snapshot: Snapshot, taluka = '') {
  return (await categoryRows(snapshot)).map(row => {
    const p = evaluatePolicy(snapshot, row, taluka, new Date());
    return {
      category_id: row.category_id, category: row.category, subcategory: row.subcategory,
      responsible_department_id: p.departmentId, responsible_department: p.department,
      default_assignee: p.owner.replace(/\s*\(Demo\)/gi, ''), sla_days: p.slaDays,
      sensitive: row.sensitive === 'True', identity_hiding: p.protect,
      default_priority: row.default_priority, auto_resolution_allowed: !p.review,
      policy_note: p.review ? 'Human review required' : row.policy_note,
      policy_version: p.version, questions: p.questions, evidence_mode: p.evidence, escalation_hours: p.hours,
    };
  });
}

export function policyDepartments(rows: CsvRow[]) {
  return rows.map(row => ({
    department_id: row.department_id,
    department_name: row.department_name,
    service_scope: row.service_scope,
    jurisdiction_type: row.jurisdiction_type,
    jurisdiction_mapping: row.jurisdiction_mapping,
    contact_email_demo: row.contact_email_demo,
    mock_webhook_id: row.mock_webhook_id,
    contact_channel: row.contact_channel,
    is_real_contact: parseCsvBoolean(row.is_real_contact),
    notes: row.notes,
  }));
}

export async function policyDirectory(snapshot: Snapshot, taluka?: string) {
  return {
    categories: await policyCategories(snapshot, taluka),
    departments: policyDepartments(snapshot.departments),
  };
}

// A privacy worker can mistake a public locality for a person's name.
// Restore only a verified pair, never arbitrary user-supplied location text.
export async function screenedLocation(taluka: string, locality: string, fields: string[]) {
  const [, maskedTaluka, maskedLocality] = fields;
  if (taluka !== maskedTaluka || locality !== maskedLocality) {
    const row = (await readDataset('history')).find(item =>
      item.broad_location_taluka === taluka && item.broad_location_locality === locality);
    if (row) return [row.broad_location_taluka, row.broad_location_locality];
  }
  return [maskedTaluka, maskedLocality];
}
