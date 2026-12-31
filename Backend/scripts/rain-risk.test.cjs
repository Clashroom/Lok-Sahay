const { test } = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');

registerHooks({
  resolve(id, ctx, next) {
    return next(ctx.parentURL?.endsWith('/caseRisk.ts') && id.startsWith('./') ? id + '.ts' : id, ctx);
  },
});
const { scoreCases } = require('../src/lib/caseRisk.ts');
const { prioritizeRain } = require('../../Frontend/src/lib/rainTriage.ts');
const now = new Date('2026-07-01T08:00:00Z');
const row = {
  id: 'private-ticket', status: 'RECEIVED', categoryId: 'C008', taluka: 'Nanded',
  priority: 'MEDIUM', workflow: { policy_version: 'V4' }, submittedAt: now,
  dueAt: new Date('2026-07-02T08:00:00Z'),
};

function forecast(amounts) {
  return Response.json({
    hourly_units: { precipitation: 'mm' },
    hourly: {
      time: Array.from({ length: 7 }, (_, i) => Math.floor(Date.now() / 3600000) * 3600 + i * 3600),
      precipitation: [20, ...amounts], // Last completed hour must not trigger a boost.
    },
  });
}

test('rain lifts new cases to HIGH; one request per taluka; dry refresh removes boost', async t => {
  t.mock.method(Date, 'now', () => +now);
  const fetch = t.mock.method(global, 'fetch', async () => forecast([1, 1, 1, 1, 1, 0]));
  const rows = ['C008', 'C027', 'C033', 'C041', 'C053'].map(categoryId => ({ ...row, categoryId, id: categoryId }));
  const risks = await scoreCases(rows, [], now);
  assert.equal(fetch.mock.callCount(), 1);
  const url = fetch.mock.calls[0].arguments[0];
  assert.deepEqual([...url.searchParams.keys()], ['latitude', 'longitude', 'hourly', 'forecast_hours', 'timeformat']);
  for (const risk of risks.values()) {
    assert.equal(risk.band, 'HIGH');
    assert.equal(risk.score, 45);
    assert.equal(risk.officialPriority, 'MEDIUM');
    assert.equal(risk.remainingHours, 24);
    assert.deepEqual(risk.reasonCodes, ['RAIN_FLOOD_RISK']);
    assert.match(risk.suggestedAction, /Dispatch/);
  }
  const urgent = { ...row, sla_risk: risks.get('C008') };
  const critical = { ...row, priority: 'CRITICAL' };
  assert.deepEqual(prioritizeRain([row, urgent, critical]), [critical, urgent, row]);
  Date.now.mock.mockImplementation(() => +now + 900000);
  fetch.mock.mockImplementation(async () => forecast([0, 0, 0, 0, 0, 0]));
  const dry = (await scoreCases([row], [], now)).get(row.id);
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(dry.band, 'LOW');
  assert.equal(dry.rain.totalMm, 0);
});

test('short downpour counts; breach, progress and score cap are respected', async t => {
  t.mock.method(global, 'fetch', async () => forecast([0, 2, 0, 0, 0, 0]));
  const ticket = { ...row, taluka: 'Bhokar' };
  const score = async (hours, events = []) => (await scoreCases([ticket], events, new Date(+now + hours * 3600000))).get(row.id);
  assert.equal((await score(0)).band, 'HIGH');
  assert.equal((await score(21)).score, 100);
  const progress = { action: 'INSPECTED', timestamp: new Date(+now + 7 * 3600000), target: row.id };
  assert.equal((await score(8, [progress])).score, 70);
  assert.equal((await score(24)).band, 'BREACHED');
});

test('unrelated, protected, legacy, held and completed tickets never request a forecast', async t => {
  const fetch = t.mock.method(global, 'fetch', async () => forecast([6, 0, 0, 0, 0, 0]));
  const rows = [
    { categoryId: 'C001' }, { categoryId: 'C033', workflow: { policy_version: 'V1' } },
    { protectedFiling: true }, { sensitive: true }, { identityHiding: true },
    { routingLocked: true }, { escalationHold: 'review' }, { status: 'RESOLVED' }, { status: 'CLOSED' },
  ].map((item, i) => ({ ...row, taluka: 'Loha', id: String(i), ...item }));
  const risks = await scoreCases(rows, [], now);
  assert.equal(fetch.mock.callCount(), 0);
  for (const risk of risks.values()) assert.equal(risk.score, 0);
  assert.equal(risks.get('8').band, 'NONE');
});

test('bad responses, network failure and unknown locations fall back to time-only risk', async t => {
  const fetch = t.mock.method(global, 'fetch', async () => { throw Error('offline'); });
  fetch.mock.mockImplementationOnce(async () => forecast([5, null, 0, 0, 0, 0]));
  const rows = ['Biloli', 'Degloor', 'Unknown'].map(taluka => ({ ...row, id: taluka, taluka }));
  const risks = await scoreCases(rows, [], now);
  assert.equal(fetch.mock.callCount(), 2);
  for (const risk of risks.values()) {
    assert.equal(risk.rain, null);
    assert.equal(risk.band, 'LOW');
  }
});
