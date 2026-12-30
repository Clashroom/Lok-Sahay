// Run with Node 24. --fast skips pacing. No network calls or database writes.
const { globSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { randomBytes } = require('node:crypto');
const { setTimeout: sleep } = require('node:timers/promises');
const ts = require('typescript');
const { NextRequest } = require('next/server');

process.chdir(resolve(__dirname, '..'));
process.env.AUTH_JWT_SECRET = randomBytes(32).toString('hex');
require('./register-ts.cjs');
const { middleware, config } = require('../src/middleware.ts');
const { createAuthToken, AUTH_COOKIE_NAME } = require('../src/lib/authJwt.ts');

function discover() {
  const rows = [];
  for (const file of globSync('src/app/api/**/route.ts').sort()) {
    const path = file.slice('src/app'.length, -'/route.ts'.length);
    const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
    const methods = new Set();
    function add(name) {
      if (/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(name)) methods.add(name);
    }
    for (const stmt of source.statements) {
      if (ts.isExportDeclaration(stmt)) {
        if (!stmt.exportClause) throw Error('Check wildcard exports in ' + file);
        for (const item of stmt.exportClause.elements) add(item.name.text);
      } else if (stmt.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword)) {
        if (ts.isFunctionDeclaration(stmt)) add(stmt.name?.text);
        if (ts.isVariableStatement(stmt)) {
          for (const item of stmt.declarationList.declarations) add(item.name.getText(source));
        }
      }
    }
    if (!methods.size) throw Error('No HTTP exports in ' + file);
    for (const method of methods) rows.push({ path, method, runs: 0, failed: 0, errors: new Set() });
  }
  if (!rows.length || !config.matcher.includes('/api/:path*')) throw Error('Check API discovery and matcher');
  return rows;
}

async function main() {
  const rows = discover();
  const tokens = { invalid: 'invalid' };
  for (const role of ['citizen', 'officer', 'admin']) {
    tokens[role] = await createAuthToken({ role, id: 'fixture', display_name: 'Fixture', department_id: 'test' });
  }
  for (const row of rows) {
    const admin = row.path.startsWith('/api/admin/');
    const staff = admin || row.path.startsWith('/api/officer/');
    row.cases = [['anonymous', staff ? 'UNAUTHENTICATED' : 'next']];
    if (staff) row.cases.push(['invalid', 'INVALID_SESSION'], ['citizen', 'FORBIDDEN'],
      ['officer', admin ? 'FORBIDDEN' : 'next'], ['admin', 'next']);
    if (!['GET', 'HEAD', 'OPTIONS'].includes(row.method)) {
      row.cases.push(['admin', 'ORIGIN_MISMATCH', 'https://other.invalid'],
        ['anonymous', 'ORIGIN_MISMATCH', 'malformed']);
    }
  }
  const total = 10000;
  const fast = process.argv.includes('--fast');
  const start = performance.now();
  console.log('Local middleware only | 10,000 calls | ' + (fast ? 'unpaced' : 'target 50/s'));
  for (let i = 0; i < total; i++) {
    if (!fast) await sleep(Math.max(0, start + i * 20 - performance.now()));
    const row = rows[i % rows.length];
    const [role, expected, origin = 'https://local.invalid'] = row.cases[row.runs++ % row.cases.length];
    const headers = { origin };
    if (tokens[role]) headers.cookie = AUTH_COOKIE_NAME + '=' + tokens[role];
    try {
      const res = await middleware(new NextRequest('https://local.invalid' + row.path, { method: row.method, headers }));
      const status = { next: 200, INVALID_SESSION: 401, UNAUTHENTICATED: 401, FORBIDDEN: 403, ORIGIN_MISMATCH: 403 }[expected];
      const actual = res.headers.get('x-middleware-next') === '1' ? 'next' : (await res.json()).error?.code;
      if (res.status !== status || actual !== expected) throw Error('received ' + res.status + ' ' + actual);
    } catch (err) {
      row.failed++;
      row.errors.add(role + ' expected ' + expected + ', ' + err.message);
    }
  }
  console.table(rows.map(r => ({
    Method: r.method, Route: r.path, Cases: Math.min(r.runs, r.cases.length),
    Calls: r.runs, Failed: r.failed, Rating: r.failed ? 'FAIL' : r.runs < r.cases.length ? 'INCOMPLETE' : 'PASS'
  })));
  for (const r of rows) for (const error of r.errors) console.error(r.method, r.path, error);
  const passed = rows.filter(r => !r.failed && r.runs >= r.cases.length).length;
  console.log('Middleware policy rating: %d/%d methods passed all cases. No handler, load or DDoS assessment.', passed, rows.length);
  if (passed !== rows.length) process.exitCode = 1;
}
main().catch(err => { console.error(err); process.exitCode = 1; });
