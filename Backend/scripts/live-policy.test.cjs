const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');
const { parse } = require('csv-parse/sync');
require('./register-ts.cjs');
const policy = require('../src/lib/livePolicy.ts');
const { loadSnapshot, evaluatePolicy } = policy;
const { retrieveCategoriesHybrid } = require('../src/lib/grievanceRag.ts');
const demo = new Date('2026-12-29');
function rows(file) {
  const bytes = readFileSync('datasets/' + file);
  assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf', file + ' UTF-8 BOM');
  return parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes), { columns: true, skip_empty_lines: true });
}

test('all independent examples agree with direct CSV lookups, not model predictions', async () => {
  const history = await require('../src/lib/datasets.ts').readDataset('history');
  assert.equal(history.length, 800);
  assert.equal(new Set(history.map(row => row.grievance_id)).size, 800);
  const validLocations = new Map();
  for (const row of history) {
    if (!validLocations.has(row.broad_location_taluka)) validLocations.set(row.broad_location_taluka, new Set());
    validLocations.get(row.broad_location_taluka).add(row.broad_location_locality);
  }
  for (const v of ['V2','V3','V4']) {
    const s = await loadSnapshot(v);
    const examples = rows(v + '/policy_cases.csv');
    const master = new Map(rows(v + '/grievance_category_master.csv').map(r => [r.category_id, r]));
    const overrides = new Map(rows(v + '/local_rules.csv').map(r => [r.taluka + ':' + r.category_id, r]));
    const fields = new Map(rows(v + '/fields.csv').map(f => [f.field_id, f]));
    const departments = new Map(rows(v + '/department_directory.csv').map(d => [d.department_id, d]));
    assert.equal(examples.length, 8000);
    assert.equal(new Set(examples.map(r => r.test_id)).size, 8000);
    const totals = { NEW: 0, OPEN: 0, review: 0, protected: 0, followUp: 0, overdue: 0 };
    for (const r of examples) {
      assert.ok(['NEW','OPEN'].includes(r.state));
      const c = master.get(r.category_id);
      assert.ok(c, r.test_id + ' category');
      assert.ok(validLocations.get(r.taluka)?.has(r.locality), r.test_id + ' location');
      assert.match(r.submitted_on, /^2026-\d{2}-\d{2}$/);
      const local = overrides.get(r.taluka + ':' + r.category_id);
      const answers = JSON.parse(r.answers_json);
      assert.ok(answers && typeof answers === 'object' && !Array.isArray(answers), r.test_id);
      const p = evaluatePolicy(s, s.categories.find(x => x.category_id === r.category_id), r.taluka, new Date(r.submitted_on), answers);
      const expected = new Date(r.submitted_on);
      expected.setUTCDate(expected.getUTCDate() + Number(local ? local.sla_days : c.sla_days));
      assert.deepEqual(p.dueAt, expected, r.test_id);
      assert.equal(p.departmentId, local ? local.department_id : c.responsible_department_id);
      const dept = departments.get(p.departmentId);
      assert.equal(p.webhook, dept.mock_webhook_id);
      assert.equal(p.owner, local ? dept.department_name + ' - Duty Officer (Demo)' : c.default_assignee);
      const protect = [c.sensitive,c.identity_hiding].includes('True');
      assert.equal(p.protect, protect);
      assert.equal(p.review, protect || c.auto_resolution_allowed !== 'True' || local?.require_review === 'True');
      assert.equal(p.evidence, c.evidence_mode || 'original');
      assert.equal(p.hours.join('|'), c.escalation_hours || '24|12');
      const missing = [], invalid = [];
      for (const id of c.required_fields.split('|')) {
        if (!(id in answers)) { missing.push(id); continue; }
        const x = answers[id], f = fields.get(id);
        const [lo, hi] = f.constraint.split('..').map(Number);
        if (!(f.type === 'text' ? typeof x === 'string' && x.trim().length :
          f.type === 'boolean' ? x === true || x === false :
          f.type === 'integer' ? Number.isSafeInteger(x) && x >= lo && x <= hi :
          new Set(f.constraint.split('|')).has(x))) invalid.push(id);
      }
      assert.deepEqual(p.missing, missing, r.test_id);
      assert.deepEqual(p.invalid, invalid, r.test_id);
      assert.deepEqual(p.questions, c.required_fields.split('|').map(id => fields.get(id)), r.test_id);
      totals[r.state]++;
      if (p.review) totals.review++;
      if (p.protect) totals.protected++;
      if (missing.length || invalid.length) totals.followUp++;
      if (expected < demo) totals.overdue++;
    }
    console.log(v, totals);
  }
});

test('switching reads just the chosen policy files and returns a coherent directory', async t => {
  const { policyDirectory } = require('../src/lib/datasets.ts');
  const read = fs.readFile;
  const opened = [];
  t.mock.method(fs, 'readFile', async (file, ...options) => {
    opened.push(path.relative('datasets', file).replaceAll('\\', '/'));
    return read(file, ...options);
  });
  for (const version of ['V4', 'V2', 'V3', 'V4']) {
    const snapshot = await loadSnapshot(version);
    const directory = await policyDirectory(snapshot);
    const published = directory.categories.filter(row => !row.category_id.startsWith('P'));
    assert.deepEqual(published.map(row => row.category_id), snapshot.categories.map(row => row.category_id));
    assert.ok(directory.categories.every(row => row.policy_version === version));
    assert.equal(directory.departments.length, 28);
    assert.deepEqual(opened.splice(0).sort(), [
      'department_directory.csv', 'fields.csv', 'grievance_category_master.csv', 'local_rules.csv',
    ].map(file => `${version}/${file}`));
  }
  const v1 = await loadSnapshot('V1');
  const v2 = await loadSnapshot('V2');
  assert.deepEqual((await policy.categoryRows(v2)).filter(row => row.category_id.startsWith('P')),
    v1.categories.filter(row => /^C03[123]$/.test(row.category_id)).map(row => ({ ...row, category_id: 'P' + row.category_id.slice(1) })));
});

test('bad masters identify the row without exposing a record', async () => {
  for (const [i, name] of policy.badMasters.entries()) {
    await assert.rejects(loadSnapshot('V3', name), [/row 52: .*duplicate/, /row 9: unknown department/,
      /row 8: unknown field/, /row 18: unsafe closure/][i]);
  }
});

test('hot RAG changes route and never confuses allegations with specialist IDs', async t => {
  let snapshot;
  t.mock.method(policy, 'activePolicy', async () => snapshot);
  const query = text => retrieveCategoriesHybrid(text, { disableEmbeddings: true });
  for (const v of ['V1','V2','V3','V4']) {
    snapshot = await loadSnapshot(v);
    const result = await query('pothole');
    assert.equal(result.candidates[0].row.responsible_department_id, v === 'V1' ? 'D001' : 'D021');
    const corruption = await query('The officer demanded a bribe');
    assert.equal(corruption.protectedCategoryId, v === 'V1' ? 'C031' : 'P031');
    if (v !== 'V1') assert.equal((await query('broken bridge railing')).candidates[0].row.category_id, 'C031');
    for (const c of snapshot.categories.slice(v === 'V1' ? 33 : 30)) {
      const result = await query(c.subcategory);
      assert.equal(result.candidates[0]?.row.category_id, c.category_id, c.subcategory);
    }
    if (v === 'V4') {
      assert.equal((await query('अधिकाऱ्याने लाच मागितली')).protectedCategoryId, 'P031');
      assert.equal((await query('पुलाचा कठडा')).candidates[0].row.category_id, 'C031');
      assert.equal((await query('पेंशन बंद')).candidates[0].row.category_id, 'C059');
      const meter = await query('water meter leak');
      assert.equal(meter.candidates[0].row.category_id, 'C052');
      assert.equal(meter.multiIssueDetected, false);
    }
    const p = evaluatePolicy(snapshot, result.candidates[0].row, 'Hadgaon', demo);
    assert.equal(p.review, v === 'V2');
  }
});
