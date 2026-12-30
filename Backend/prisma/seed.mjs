import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../scripts/register-ts.cjs');
require('@next/env').loadEnvConfig(process.cwd(), true);
const { encryptField } = require('../src/lib/dataProtection.ts');
const { recordEvent } = require('../src/lib/audit.ts');

const prisma = new PrismaClient();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_DIR = path.resolve(__dirname, '../datasets');

const STATUS_MAP = {
  received: 'RECEIVED',
  'pending review': 'PENDING_REVIEW',
  assigned: 'ASSIGNED',
  'in progress': 'IN_PROGRESS',
  resolved: 'RESOLVED',
  closed: 'CLOSED',
  reopened: 'REOPENED',
};

const OPEN_STATUSES = new Set(['RECEIVED', 'PENDING_REVIEW', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED']);
const MAX_SEED_CASES = 80;
const DAY_MS = 86_400_000;

function todayUtcStart() {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 9, 0, 0, 0);
}

async function main() {
  const passwordHash = await bcrypt.hash('demo', 12);

  const accounts = [
    ['OFF-NANDED-01', 'Er. S. Deshmukh (Water Supply)', 'OFFICER', 'D002'],
    ['OFF-ROADS-01', 'Public Works Duty Officer', 'OFFICER', 'D001'],
    ['PMC-JE-1042', 'Er. A. Kulkarni (Duty Officer - PWD)', 'OFFICER', 'D001'],
    ['REV-NANDED-01', 'Protected Case Reviewer', 'OFFICER', 'D020'],
    ['ADM-NANDED-01', 'District Grievance Nodal Admin', 'ADMIN', 'D020'],
    ['DAK-NANDED-01', 'Nanded Inward Mail Desk', 'POSTAL_DESK', 'D020'],
  ];
  const departments = parse(await fs.readFile(path.join(DATASET_DIR, 'V2', 'department_directory.csv'), 'utf8'),
    { bom: true, columns: true, skip_empty_lines: true, trim: true });
  for (const { department_id: id, department_name: name } of departments) {
    if (!accounts.some(account => account[3] === id && account[0].startsWith('OFF-'))) {
      accounts.push([`OFF-${id}-01`, `Duty Officer · ${name}`, 'OFFICER', id]);
    }
    accounts.push([`SUP-${id}-01`, `Supervisor · ${name}`, 'OFFICER', id],
      [`SR-${id}-01`, `Senior Officer · ${name}`, 'OFFICER', id]);
  }

  const levelFor = id => id.startsWith('SUP-') ? 1 : id.startsWith('SR-') ? 2 : 0;
  if (process.argv.includes('--staff-only')) {
    if (process.env.NODE_ENV === 'production' || process.env.DEMO_AUTH_ENABLED === 'false') {
      throw new Error('Demo staff setup is disabled.');
    }
    const result = await prisma.user.createMany({
      data: accounts.map(([id, displayName, role, departmentId]) => ({ id, displayName, role, departmentId, passwordHash, staffLevel: levelFor(id) })),
      skipDuplicates: true,
    });
    console.log(`Added ${result.count} missing demo accounts. Existing accounts and grievances unchanged.`);
    return;
  }

  for (const [id, displayName, role, departmentId] of accounts) {
    await prisma.user.upsert({
      where: { id },
      update: { displayName, role, departmentId, passwordHash, staffLevel: levelFor(id) },
      create: { id, displayName, role, departmentId, passwordHash, staffLevel: levelFor(id) },
    });
  }

  // Seed representative cases from mock_grievance_history CSV into grievances
  const csvPath = path.join(DATASET_DIR, 'mock_grievance_history-DQoWAPK0.csv');
  const rawCsv = await fs.readFile(csvPath, 'utf8');
  const records = parse(rawCsv, {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  const sorted = [...records].sort((a, b) =>
    String(b.submission_date ?? '').localeCompare(String(a.submission_date ?? ''))
  );
  const subset = sorted.slice(0, MAX_SEED_CASES);

  // Build deterministic demo incident clusters prioritizing OPEN rows so clusters show Confirmed & Unconfirmed states
  const routine = subset.filter(row => ![row.sensitive, row.identity_hiding].some(flag => String(flag).toLowerCase() === 'true'));
  const openSubset = routine.filter((row) => {
    const key = String(row.status ?? 'In Progress').trim().toLowerCase();
    return OPEN_STATUSES.has(STATUS_MAP[key] ?? 'IN_PROGRESS');
  });
  const byCatTaluka = new Map();
  for (const row of openSubset) {
    const id = String(row.grievance_id ?? '').trim().toUpperCase();
    const catId = String(row.category_id ?? '').trim();
    const taluka = String(row.broad_location_taluka ?? 'Nanded').trim();
    if (!id || !catId) continue;
    const key = `${row.department_id}::${catId}::${taluka}`;
    const list = byCatTaluka.get(key) ?? [];
    list.push(row);
    byCatTaluka.set(key, list);
  }

  const incidentByGrievance = new Map();
  const clusterIds = [];
  const multiGroups = Array.from(byCatTaluka.values())
    .filter((group) => group.length >= 2)
    .sort((a, b) => b.length - a.length)
    .slice(0, 5);

  if (multiGroups.length < 4) {
    const byCat = new Map();
    for (const row of openSubset) {
      const catId = String(row.category_id ?? '').trim();
      if (!catId) continue;
      const key = `${row.department_id}::${catId}`;
      const list = byCat.get(key) ?? [];
      list.push(row);
      byCat.set(key, list);
    }
    for (const group of Array.from(byCat.values()).sort((a, b) => b.length - a.length)) {
      if (multiGroups.length >= 5) break;
      const sampleId = String(group[0]?.grievance_id ?? '').trim().toUpperCase();
      if (!group.length || group.length < 2 || incidentByGrievance.has(sampleId)) continue;
      if (multiGroups.some((existing) => existing[0]?.category_id === group[0]?.category_id)) continue;
      multiGroups.push(group.slice(0, 4));
    }
  }

  // Fallback to all rows if open rows alone yielded fewer than 3 clusters
  if (multiGroups.length < 3) {
    const allByCat = new Map();
    for (const row of routine) {
      const catId = String(row.category_id ?? '').trim();
      if (!catId) continue;
      const key = `${row.department_id}::${catId}`;
      const list = allByCat.get(key) ?? [];
      list.push(row);
      allByCat.set(key, list);
    }
    for (const group of Array.from(allByCat.values()).sort((a, b) => b.length - a.length)) {
      if (multiGroups.length >= 5) break;
      if (group.length < 2) continue;
      if (multiGroups.some((existing) => existing[0]?.category_id === group[0]?.category_id)) continue;
      multiGroups.push(group.slice(0, 3));
    }
  }

  multiGroups.forEach((group, idx) => {
    const clusterId = `INC-DEMO-${String(idx + 1).padStart(2, '0')}`;
    clusterIds.push(clusterId);
    for (const row of group.slice(0, 4)) {
      const id = String(row.grievance_id ?? '').trim().toUpperCase();
      if (id && !incidentByGrievance.has(id)) {
        incidentByGrievance.set(id, clusterId);
      }
    }
  });

  // Track open-case index so SLA buckets split equally: 100% Breached, 80% Critical, 50% Warning
  const baseUtc = todayUtcStart();
  let openIdx = 0;
  let seededCases = 0;

  for (const row of subset) {
    const id = String(row.grievance_id ?? '').trim().toUpperCase();
    if (!id) continue;

    const statusKey = String(row.status ?? 'In Progress').trim().toLowerCase();
    const status = STATUS_MAP[statusKey] ?? 'IN_PROGRESS';
    const isOpen = OPEN_STATUSES.has(status);

    let submittedAt = row.submission_date ? new Date(`${row.submission_date}T09:00:00Z`) : new Date(baseUtc);
    let slaDays = Math.max(2, Number.parseInt(String(row.sla_days ?? '5'), 10) || 5);

    if (isOpen) {
      const bucket = openIdx % 3;
      openIdx += 1;
      if (bucket === 0) {
        // 100% Breached (e.g., 7/5 = 140%)
        slaDays = 5;
        submittedAt = new Date(baseUtc - 7 * DAY_MS);
      } else if (bucket === 1) {
        // 80% Critical (5/6 = 83%)
        slaDays = 6;
        submittedAt = new Date(baseUtc - 5 * DAY_MS);
      } else {
        // 50% Warning (3/5 = 60%)
        slaDays = 5;
        submittedAt = new Date(baseUtc - 3 * DAY_MS);
      }
    }

    const dueAt = new Date(submittedAt.getTime() + slaDays * DAY_MS);
    const sensitive = String(row.sensitive ?? '').toLowerCase() === 'true';
    const identityHiding = String(row.identity_hiding ?? '').toLowerCase() === 'true';
    const complaintText = String(row.complaint_text ?? '').trim();
    const incidentId = incidentByGrievance.get(id) ?? null;

    const workflow = {
      retrievalEligible: !sensitive && !identityHiding,
      resolution_text: row.resolution_text || '',
      resolution_date: row.resolution_date || null,
      resolution_actor: row.resolution_actor || 'NOT_RESOLVED',
      citizen_feedback: row.citizen_feedback || '',
      data_origin: row.data_origin || 'SYNTHETIC_DEMO',
    };

    await prisma.grievance.upsert({
      where: { id },
      update: {
        categoryId: String(row.category_id ?? '').trim(),
        departmentId: String(row.department_id ?? '').trim(),
        status,
        priority: String(row.priority ?? 'MEDIUM').trim().toUpperCase(),
        descriptionMasked: complaintText,
        descriptionEnc: encryptField(complaintText, id + ':description'),
        language: 'en',
        taluka: String(row.broad_location_taluka ?? 'Nanded').trim(),
        locality: String(row.broad_location_locality ?? '').trim(),
        submittedAt,
        dueAt,
        sensitive,
        identityHiding,
        protectedFiling: sensitive || identityHiding,
        incidentId,
        workflow,
        confidence: sensitive ? 0.72 : 0.91,
        gateOutcome: sensitive ? 'HUMAN_REVIEW' : 'AUTO_ROUTED',
        gateReason: sensitive
          ? 'Flagged for mandatory human officer review by Category Master policy.'
          : 'Matched Category Master routing rule from seeded civic dataset.',
      },
      create: {
        id,
        categoryId: String(row.category_id ?? '').trim(),
        departmentId: String(row.department_id ?? '').trim(),
        status,
        priority: String(row.priority ?? 'MEDIUM').trim().toUpperCase(),
        descriptionMasked: complaintText,
        descriptionEnc: encryptField(complaintText, id + ':description'),
        language: 'en',
        taluka: String(row.broad_location_taluka ?? 'Nanded').trim(),
        locality: String(row.broad_location_locality ?? '').trim(),
        submittedAt,
        dueAt,
        sensitive,
        identityHiding,
        protectedFiling: sensitive || identityHiding,
        incidentId,
        workflow,
        confidence: sensitive ? 0.72 : 0.91,
        gateOutcome: sensitive ? 'HUMAN_REVIEW' : 'AUTO_ROUTED',
        gateReason: sensitive
          ? 'Flagged for mandatory human officer review by Category Master policy.'
          : 'Matched Category Master routing rule from seeded civic dataset.',
      },
    });
    seededCases += 1;
  }

  // Mark the first cluster as confirmed so Incidents view shows both Confirmed & Unconfirmed clusters
  if (clusterIds.length > 0) {
    const confirmedTarget = clusterIds[0];
    const existingConfirm = await prisma.portalEvent.findFirst({
      where: { target: confirmedTarget, action: 'CONFIRM_INCIDENT' },
    });
    if (!existingConfirm) {
      await prisma.$transaction(tx => recordEvent(tx, 'ADM-NANDED-01', 'admin', 'CONFIRM_INCIDENT',
        confirmedTarget, 'Confirmed synthetic incident', 'incident'));
    }
  }

  console.log(
    `Seeded ${accounts.length} staff accounts across ${departments.length} departments, ${seededCases} grievances (${openIdx} open across equal SLA tiers), and ${clusterIds.length} incident clusters.`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => prisma.$disconnect());
