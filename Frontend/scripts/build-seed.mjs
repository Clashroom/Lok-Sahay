import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');
const RESOURCES_DIR =
  process.env.LOK_SAHAY_RESOURCES_DIR || 'L:\\Clashroom\\Lok-Sahay\\Resources';
const SEED_OUT_DIR = path.join(FRONTEND_ROOT, 'src', 'data', 'seed');

const FILES = {
  categories: 'grievance_category_master-BBrN-qEO.csv',
  departments: 'department_directory-CyhHxWN9.csv',
  history: 'mock_grievance_history-DQoWAPK0.csv',
};

const REQUIRED_COLUMNS = {
  categories: [
    'category_id',
    'category',
    'subcategory',
    'responsible_department_id',
    'responsible_department',
    'default_assignee',
    'sla_days',
    'sensitive',
    'identity_hiding',
    'default_priority',
    'auto_resolution_allowed',
    'policy_note',
  ],
  departments: [
    'department_id',
    'department_name',
    'service_scope',
    'jurisdiction_type',
    'jurisdiction_mapping',
    'contact_email_demo',
    'contact_channel',
    'mock_webhook_id',
    'is_real_contact',
    'notes',
  ],
  history: [
    'grievance_id',
    'complaint_text',
    'category_id',
    'category',
    'subcategory',
    'department_id',
    'broad_location_taluka',
    'broad_location_locality',
    'submission_date',
    'resolution_date',
    'status',
    'resolution_text',
    'citizen_feedback',
    'priority',
    'sla_days',
    'sensitive',
    'identity_hiding',
    'resolution_actor',
    'ai_auto_closed',
    'data_origin',
  ],
};

function parseCsv(rawText) {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.length > 0)) {
      rows.push(row);
    }
  }

  return rows;
}

function readCsvObjects(filePath, requiredCols, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`[seed] Missing CSV file (${label}): ${filePath}`);
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  const rows = parseCsv(raw);
  if (rows.length < 2) {
    throw new Error(`[seed] CSV (${label}) has no data rows: ${filePath}`);
  }

  const header = rows[0].map((col) => col.trim());
  for (const reqCol of requiredCols) {
    if (!header.includes(reqCol)) {
      throw new Error(`[seed] Missing required column "${reqCol}" in ${label}`);
    }
  }

  return rows.slice(1).map((values, rowIdx) => {
    if (values.length !== header.length) {
      throw new Error(
        `[seed] Column count mismatch in ${label} at row ${rowIdx + 2}: expected ${header.length}, got ${values.length}`
      );
    }
    const obj = {};
    for (let i = 0; i < header.length; i += 1) {
      obj[header[i]] = values[i].trim();
    }
    return obj;
  });
}

function parseBool(value, fieldName, id) {
  const normalized = value.toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  throw new Error(`[seed] Invalid boolean "${value}" for ${fieldName} on ${id}`);
}

function parseIntStrict(value, fieldName, id) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) {
    throw new Error(`[seed] Invalid integer "${value}" for ${fieldName} on ${id}`);
  }
  return n;
}

function assertUniqueIds(rows, idField, label) {
  const seen = new Set();
  for (const row of rows) {
    const id = row[idField];
    if (!id) {
      throw new Error(`[seed] Empty ${idField} in ${label}`);
    }
    if (seen.has(id)) {
      throw new Error(`[seed] Duplicate ${idField} "${id}" in ${label}`);
    }
    seen.add(id);
  }
  return seen;
}

function isOpenStatus(status) {
  return (
    status === 'Submitted' ||
    status === 'Received' ||
    status === 'Assigned' ||
    status === 'In Progress' ||
    status === 'Reopened'
  );
}

function selectStratifiedPreview(allHistory, categories) {
  const picked = new Map();
  const sortedRecent = [...allHistory].sort((a, b) =>
    b.submission_date.localeCompare(a.submission_date)
  );

  // 1. At least 1 representative row per category (C001-C030), preferring open recent cases
  for (const cat of categories) {
    const openMatch = sortedRecent.find(
      (r) => r.category_id === cat.category_id && isOpenStatus(r.status)
    );
    const anyMatch = sortedRecent.find((r) => r.category_id === cat.category_id);
    const chosen = openMatch || anyMatch;
    if (chosen) {
      picked.set(chosen.grievance_id, chosen);
    }
  }

  // 2. Active sensitive cases for Officer Review Queue
  let sensitiveAdded = 0;
  for (const row of sortedRecent) {
    if (sensitiveAdded >= 6) break;
    if (row.sensitive && isOpenStatus(row.status) && !picked.has(row.grievance_id)) {
      picked.set(row.grievance_id, row);
      sensitiveAdded += 1;
    }
  }

  // 3. Open SLA-risk cases near maxSubmissionDate
  let slaAdded = 0;
  for (const row of sortedRecent) {
    if (slaAdded >= 8) break;
    if (
      isOpenStatus(row.status) &&
      row.sla_days <= 5 &&
      !picked.has(row.grievance_id)
    ) {
      picked.set(row.grievance_id, row);
      slaAdded += 1;
    }
  }

  // 4. Resolved/Closed historical precedent cases for Evidence Retrieval
  const evidenceCategories = new Set([
    'C001',
    'C003',
    'C006',
    'C008',
    'C009',
    'C012',
    'C017',
    'C025',
  ]);
  let evidenceAdded = 0;
  for (const row of sortedRecent) {
    if (evidenceAdded >= 12) break;
    if (
      !isOpenStatus(row.status) &&
      evidenceCategories.has(row.category_id) &&
      row.resolution_text &&
      !picked.has(row.grievance_id)
    ) {
      picked.set(row.grievance_id, row);
      evidenceAdded += 1;
    }
  }

  return Array.from(picked.values()).slice(0, 56);
}

function buildAggregates(allHistory) {
  const msPerDay = 24 * 60 * 60 * 1000;

  const hotspotBuckets = new Map();
  const recurrenceBuckets = new Map();

  let openCases = 0;
  let resolvedOrClosed = 0;
  let sensitiveCases = 0;
  let sensitiveAiAutoClosedCount = 0;
  let resDaysSum = 0;
  let resDaysCount = 0;
  let withinSlaCount = 0;

  for (const row of allHistory) {
    const open = isOpenStatus(row.status);
    if (open) {
      openCases += 1;
    } else {
      resolvedOrClosed += 1;
    }

    if (row.sensitive) {
      sensitiveCases += 1;
      if (row.ai_auto_closed) sensitiveAiAutoClosedCount += 1;
    }

    if (!open && row.resolution_date) {
      const subMs = Date.parse(row.submission_date);
      const resMs = Date.parse(row.resolution_date);
      if (!Number.isNaN(subMs) && !Number.isNaN(resMs)) {
        const days = Math.max(0, Math.round((resMs - subMs) / msPerDay));
        resDaysSum += days;
        resDaysCount += 1;
        if (days <= row.sla_days) withinSlaCount += 1;
      }
    }

    const key = `${row.broad_location_taluka}::${row.broad_location_locality}::${row.category_id}`;
    const recArr = recurrenceBuckets.get(key) ?? [];
    recArr.push(row);
    recurrenceBuckets.set(key, recArr);

    if (open) {
      const hotArr = hotspotBuckets.get(key) ?? [];
      hotArr.push(row);
      hotspotBuckets.set(key, hotArr);
    }
  }

  const hotspots = [];
  for (const [key, items] of hotspotBuckets.entries()) {
    if (items.length >= 2) {
      const first = items[0];
      hotspots.push({
        id: `HOT-SEED-${key}`,
        taluka: first.broad_location_taluka,
        locality: first.broad_location_locality,
        category_id: first.category_id,
        category: first.category,
        subcategory: first.subcategory,
        open_count: items.length,
        total_count: recurrenceBuckets.get(key)?.length ?? items.length,
        critical_count: items.filter((r) => r.priority === 'CRITICAL').length,
        department_id: first.department_id,
        window_days: 90,
      });
    }
  }
  hotspots.sort((a, b) => b.open_count - a.open_count);

  const recurrences = [];
  for (const [key, items] of recurrenceBuckets.entries()) {
    if (items.length >= 3) {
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
      recurrences.push({
        id: `REC-SEED-${key}`,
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
  recurrences.sort((a, b) => b.total_cases - a.total_cases);

  return {
    hotspots: hotspots.slice(0, 25),
    recurrences: recurrences.slice(0, 25),
    evalBaselines: {
      totalCases: allHistory.length,
      openCases,
      resolvedOrClosed,
      sensitiveCases,
      sensitiveAiAutoClosedCount,
      avgResolutionDays:
        resDaysCount > 0 ? Number((resDaysSum / resDaysCount).toFixed(1)) : 0,
      slaWithinTargetPct:
        resDaysCount > 0 ? Math.round((withinSlaCount / resDaysCount) * 100) : 100,
    },
  };
}

function main() {
  const rawCategories = readCsvObjects(
    path.join(RESOURCES_DIR, FILES.categories),
    REQUIRED_COLUMNS.categories,
    'categories'
  );
  const rawDepartments = readCsvObjects(
    path.join(RESOURCES_DIR, FILES.departments),
    REQUIRED_COLUMNS.departments,
    'departments'
  );
  const rawHistory = readCsvObjects(
    path.join(RESOURCES_DIR, FILES.history),
    REQUIRED_COLUMNS.history,
    'history'
  );

  const categoryIds = assertUniqueIds(rawCategories, 'category_id', 'categories');
  const departmentIds = assertUniqueIds(rawDepartments, 'department_id', 'departments');
  assertUniqueIds(rawHistory, 'grievance_id', 'history');

  const categories = rawCategories.map((row) => {
    if (!departmentIds.has(row.responsible_department_id)) {
      throw new Error(
        `[seed] Join error: category ${row.category_id} references unknown responsible_department_id "${row.responsible_department_id}"`
      );
    }
    return {
      category_id: row.category_id,
      category: row.category,
      subcategory: row.subcategory,
      responsible_department_id: row.responsible_department_id,
      responsible_department: row.responsible_department,
      default_assignee: row.default_assignee,
      sla_days: parseIntStrict(row.sla_days, 'sla_days', row.category_id),
      sensitive: parseBool(row.sensitive, 'sensitive', row.category_id),
      identity_hiding: parseBool(row.identity_hiding, 'identity_hiding', row.category_id),
      default_priority: row.default_priority,
      auto_resolution_allowed: parseBool(
        row.auto_resolution_allowed,
        'auto_resolution_allowed',
        row.category_id
      ),
      policy_note: row.policy_note,
    };
  });

  // Trim repeated 170-char jurisdiction list in departments.json for lean frontend bundle
  const departments = rawDepartments.map((row) => ({
    department_id: row.department_id,
    department_name: row.department_name,
    service_scope: row.service_scope,
    jurisdiction_type: row.jurisdiction_type,
    jurisdiction_mapping: 'District-wide (16 Nanded talukas)',
    contact_email_demo: row.contact_email_demo,
    contact_channel: row.contact_channel,
    mock_webhook_id: row.mock_webhook_id,
    is_real_contact: parseBool(row.is_real_contact, 'is_real_contact', row.department_id),
    notes: row.notes,
  }));

  const policyAnomalies = [];
  const statusCounts = {};
  const priorityCounts = {};
  const talukaSet = new Set();
  const localityByTalukaMap = new Map();
  const localityKeySet = new Set();
  let minSubmissionDate = '';
  let maxSubmissionDate = '';

  const fullHistory = rawHistory.map((row) => {
    if (!categoryIds.has(row.category_id)) {
      throw new Error(
        `[seed] Join error: history ${row.grievance_id} references unknown category_id "${row.category_id}"`
      );
    }
    if (!departmentIds.has(row.department_id)) {
      throw new Error(
        `[seed] Join error: history ${row.grievance_id} references unknown department_id "${row.department_id}"`
      );
    }

    const sensitive = parseBool(row.sensitive, 'sensitive', row.grievance_id);
    const identityHiding = parseBool(row.identity_hiding, 'identity_hiding', row.grievance_id);
    const aiAutoClosed = parseBool(row.ai_auto_closed, 'ai_auto_closed', row.grievance_id);

    if (sensitive && aiAutoClosed) {
      policyAnomalies.push({
        grievance_id: row.grievance_id,
        category_id: row.category_id,
        reason: 'sensitive && ai_auto_closed',
      });
    }

    statusCounts[row.status] = (statusCounts[row.status] || 0) + 1;
    priorityCounts[row.priority] = (priorityCounts[row.priority] || 0) + 1;
    if (row.broad_location_taluka) {
      talukaSet.add(row.broad_location_taluka);
      if (row.broad_location_locality) {
        const locTrimmed = row.broad_location_locality.trim();
        const locLower = locTrimmed.toLowerCase();
        localityKeySet.add(`${row.broad_location_taluka.toLowerCase()}::${locLower}`);
        const locMap = localityByTalukaMap.get(row.broad_location_taluka) ?? new Map();
        const existingLoc = locMap.get(locLower);
        if (!existingLoc || (locTrimmed === locTrimmed.toUpperCase() && existingLoc !== existingLoc.toUpperCase())) {
          locMap.set(locLower, locTrimmed);
        }
        localityByTalukaMap.set(row.broad_location_taluka, locMap);
      }
    }
    if (!minSubmissionDate || row.submission_date < minSubmissionDate) {
      minSubmissionDate = row.submission_date;
    }
    if (!maxSubmissionDate || row.submission_date > maxSubmissionDate) {
      maxSubmissionDate = row.submission_date;
    }

    return {
      grievance_id: row.grievance_id,
      complaint_text: row.complaint_text,
      category_id: row.category_id,
      category: row.category,
      subcategory: row.subcategory,
      department_id: row.department_id,
      broad_location_taluka: row.broad_location_taluka,
      broad_location_locality: row.broad_location_locality,
      submission_date: row.submission_date,
      resolution_date: row.resolution_date ? row.resolution_date : null,
      status: row.status,
      resolution_text: row.resolution_text,
      citizen_feedback: row.citizen_feedback,
      priority: row.priority,
      sla_days: parseIntStrict(row.sla_days, 'sla_days', row.grievance_id),
      sensitive,
      identity_hiding: identityHiding,
      resolution_actor: row.resolution_actor,
      ai_auto_closed: aiAutoClosed,
      data_origin: row.data_origin,
    };
  });

  const sortedTalukas = [...talukaSet].sort();
  const localitiesByTaluka = {};
  for (const t of sortedTalukas) {
    const locMap = localityByTalukaMap.get(t);
    localitiesByTaluka[t] = locMap ? [...locMap.values()].sort() : [];
  }
  const locations = {
    talukas: sortedTalukas,
    localitiesByTaluka,
  };

  const historyPreview = selectStratifiedPreview(fullHistory, categories);
  const aggregates = buildAggregates(fullHistory);

  const meta = {
    generatedAt: new Date().toISOString(),
    sourceDir: RESOURCES_DIR,
    counts: {
      categories: categories.length,
      departments: departments.length,
      history: fullHistory.length,
      frontendSampleHistory: historyPreview.length,
      talukas: sortedTalukas.length,
      localities: localityKeySet.size,
    },
    dateRange: {
      minSubmissionDate,
      maxSubmissionDate,
    },
    statusCounts,
    priorityCounts,
    talukas: sortedTalukas,
    policyAnomalyCount: policyAnomalies.length,
    policyAnomalies,
  };

  fs.mkdirSync(SEED_OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(SEED_OUT_DIR, 'categories.json'), JSON.stringify(categories, null, 2));
  fs.writeFileSync(path.join(SEED_OUT_DIR, 'departments.json'), JSON.stringify(departments, null, 2));
  fs.writeFileSync(path.join(SEED_OUT_DIR, 'locations.json'), JSON.stringify(locations, null, 2));
  fs.writeFileSync(path.join(SEED_OUT_DIR, 'aggregates.json'), JSON.stringify(aggregates, null, 2));
  fs.writeFileSync(path.join(SEED_OUT_DIR, 'history.json'), JSON.stringify(historyPreview, null, 2));
  fs.writeFileSync(path.join(SEED_OUT_DIR, 'meta.json'), JSON.stringify(meta, null, 2));

  console.log('[seed] Generated lean frontend seed JSONs in src/data/seed/:');
  console.log(
    JSON.stringify(
      {
        counts: meta.counts,
        aggregates: {
          hotspots: aggregates.hotspots.length,
          recurrences: aggregates.recurrences.length,
        },
        policyAnomalyCount: meta.policyAnomalyCount,
      },
      null,
      2
    )
  );
}

main();
