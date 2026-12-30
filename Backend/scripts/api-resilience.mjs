// Run with Node 20+ against a local test instance (prefer a production build):
// node Backend/scripts/api-resilience.mjs [--smoke | --list]
// Anonymous boundary checks only. No credentials, valid submissions or redirects.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import ts from 'typescript';

const base = 'http://10.70.3.121:3001/api/';
const rate = 50;
const maxPending = 50;
const root = fileURLToPath(new URL('../src/app/api/', import.meta.url));
const mode = process.argv[2];
if (process.argv.length > 3 || ![undefined, '--smoke', '--list'].includes(mode)) {
  console.error('Usage: node api-resilience.mjs [--smoke | --list]');
  process.exit(2);
}

// Keep the request contract explicit: never guess a safe input for a new route.
const contracts = new Map();
expect('GET', [403], 'whatsapp/webhook');
expect('POST', [403], 'whatsapp/webhook');
function expect(method, statuses, paths) {
  for (const path of paths.split(' ')) contracts.set(method + ' ' + path, statuses);
}
expect('GET', [200], 'health health/ready asr auth/me categories departments locations');
expect('GET', [400], 'track');
expect('GET', [401], 'admin/callbacks admin/health admin/policy citizen/grievances notifications');
expect('GET', [401], 'officer/alerts officer/analytics officer/attachment officer/memory officer/recurrence officer/workspace');
expect('GET', [403], 'citizen/whatsapp');
expect('POST', [200], 'auth/logout');
expect('POST', [400], 'asr auth/login callbacks chat grievances grievances/prepare track/receipt tts');
expect('POST', [400, 403], 'citizen/otp/request citizen/otp/verify');
expect('POST', [401], 'admin/agent admin/policy grievances/action officer/attachment officer/incidents/resolve');
expect('POST', [401, 404], 'internal/n8n/events internal/webhooks/mock');
expect('POST', [403], 'auth/change-password citizen/whatsapp');
expect('PATCH', [401], 'notifications officer/alerts officer/recurrence officer/workspace');
expect('DELETE', [403], 'citizen/whatsapp');
expect('DELETE', [200], 'track/receipt');

function discover(dir, found = new Set()) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) discover(file, found);
    if (entry.name !== 'route.ts') continue;
    const path = relative(root, dir).split(sep).join('/');
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
    function add(name) {
      if (/^(GET|HEAD|POST|PUT|DELETE|PATCH|OPTIONS)$/.test(name)) found.add(name + ' ' + path);
    }
    for (const node of source.statements) {
      if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
        for (const item of node.exportClause.elements) add(item.name.text);
      }
      if (!node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
      if (ts.isFunctionDeclaration(node)) add(node.name?.text);
      if (ts.isVariableStatement(node)) {
        for (const item of node.declarationList.declarations) add(item.name.getText(source));
      }
    }
  }
  return found;
}

const found = discover(root);
const missing = [...found].filter(key => !contracts.has(key));
const stale = [...contracts.keys()].filter(key => !found.has(key));
if (missing.length || stale.length) {
  console.error('Update the test contracts before running:', { missing, stale });
  process.exit(2);
}

const endpoints = [...contracts].map(([key, expected]) => {
  const [method, path] = key.split(' ');
  return { key, method, path, expected, times: [], passed: 0, statuses: {}, failures: {} };
});
const cases = [];
for (const endpoint of endpoints) {
  const { method, path, expected } = endpoint;
  const write = method !== 'GET';
  const add = (name, statuses, body, origin) => cases.push({ endpoint, name, statuses, body, origin });
  const body = path === 'asr' && write ? new FormData() : write ? '{}' : undefined;
  add(expected.includes(200) ? 'baseline' : 'anonymous/empty', expected, body);
  if (write) {
    add('foreign origin', [403], body, 'https://example.invalid');
    if (expected.includes(400) && path !== 'asr') add('invalid JSON', expected, '{');
  }
}
if (mode === '--list') {
  console.table(cases.map(c => ({ endpoint: c.endpoint.key, check: c.name, expected: c.statuses.join('/') })));
  process.exit(0);
}

const total = mode === '--smoke' ? cases.length : 10_000;
const pending = new Set();
const all = { times: [], passed: 0, statuses: {}, failures: {} };
let stopped = false;
let consecutiveErrors = 0;
process.on('SIGINT', () => { stopped = true; });

async function check({ endpoint, name, statuses, body, origin }) {
  const start = performance.now();
  let status, problem;
  try {
    const headers = { accept: 'application/json' };
    if (typeof body === 'string') headers['content-type'] = 'application/json';
    if (origin) headers.origin = origin;
    const response = await fetch(base + endpoint.path, {
      method: endpoint.method, body, headers, redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
    status = response.status;
    const text = await response.text();
    if (!statuses.includes(status)) problem = String(status);
    else if (status === 200 || origin) {
      let json;
      try { json = JSON.parse(text); } catch { problem = 'invalid JSON response'; }
      if (origin && json?.error?.code !== 'ORIGIN_MISMATCH') problem = 'missing origin rejection';
      if (status === 200 && json?.data == null && !(endpoint.path === 'asr' && json?.ok === true)) {
        problem = 'missing success data';
      }
      if (status === 200 && endpoint.path === 'auth/me' && json?.data?.user !== null) {
        problem = 'expected anonymous user';
      }
    }
  } catch (error) {
    status = error.name === 'TimeoutError' ? 'timeout' : 'network';
    problem = status;
  }
  const elapsed = performance.now() - start;
  for (const row of [endpoint, all]) {
    row.times.push(elapsed);
    row.statuses[status] = (row.statuses[status] ?? 0) + 1;
    if (!problem) row.passed++;
    else {
      const reason = name + ': ' + problem;
      row.failures[reason] = (row.failures[reason] ?? 0) + 1;
    }
  }
  consecutiveErrors = typeof status !== 'number' || status >= 500 ? consecutiveErrors + 1 : 0;
  if (consecutiveErrors === 20) {
    console.error('Stopping after 20 consecutive transport or server errors.');
    stopped = true;
  }
}

function summary(row) {
  const times = row.times.sort((a, b) => a - b);
  const n = times.length;
  const ms = p => Math.round(times[Math.ceil(n * p) - 1]);
  const pass = row.passed / n;
  const grade = !n ? '-' : pass === 1 && ms(.95) <= 250 ? 'A'
    : pass >= .99 && ms(.95) <= 500 ? 'B' : pass >= .95 && ms(.95) <= 1000 ? 'C' : 'D';
  return {
    Sent: n, Pass: row.passed, Fail: n - row.passed, '429': row.statuses[429] ?? 0,
    'p50 ms': n ? ms(.5) : '-', 'p95 ms': n ? ms(.95) : '-', 'p99 ms': n ? ms(.99) : '-',
    Grade: grade, 'Status:count': Object.entries(row.statuses).map(pair => pair.join(':')).join(' '),
  };
}

console.log(base, '|', endpoints.length, 'methods |', cases.length, 'cases |', total, 'requests | target', rate, 'req/s');
const start = performance.now();
let next = start;
let sent = 0;
while (sent < total && !stopped) {
  if (pending.size >= maxPending) await Promise.race(pending);
  const wait = next - performance.now();
  if (wait > 0) await sleep(Math.ceil(wait));
  if (stopped) break;
  // Keep a steady schedule, but never replay a backlog after a stall.
  next = Math.max(next + 1000 / rate, performance.now() + 500 / rate);
  const task = check(cases[sent++ % cases.length]).finally(() => pending.delete(task));
  pending.add(task);
  if (sent % 1000 === 0) console.log(sent + '/' + total + ' sent');
}
const dispatchSeconds = (performance.now() - start) / 1000;
await Promise.all(pending);
const seconds = (performance.now() - start) / 1000;
const table = Object.fromEntries(endpoints.map(row => [row.key, summary(row)]));
table.TOTAL = summary(all);
if (sent !== total) table.TOTAL.Grade = 'INCOMPLETE';
console.table(table);
for (const row of endpoints) {
  if (row.times.length !== row.passed) console.log(row.key, row.failures);
}
console.log(`${sent}/${total} sent | ${((sent - 1) / dispatchSeconds).toFixed(1)} req/s | ${seconds.toFixed(1)}s including drain`);
console.log('Response grades (pass rate / p95): A 100% / <=250ms, B >=99% / <=500ms, C >=95% / <=1s, D otherwise.');
console.log('429 counts as throttled, not a contract pass. Grades measure anonymous responses, not DDoS protection.');
if (sent !== total || all.passed !== sent) process.exitCode = 1;
