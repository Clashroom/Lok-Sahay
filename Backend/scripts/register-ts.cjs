const { registerHooks } = require('node:module');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');

// Load the same TypeScript modules in Node scripts as in the API.
registerHooks({
  resolve(id, ctx, next) {
    if (id.startsWith('@/')) id = pathToFileURL(resolve('src', id.slice(2) + '.ts')).href;
    if (id.startsWith('.') && ctx.parentURL?.endsWith('.ts')) {
      const url = new URL(id + '.ts', ctx.parentURL);
      if (existsSync(url)) id = url.href;
    }
    if (id.startsWith('file:') && id.endsWith('.ts')) return { url: id, shortCircuit: true, format: 'commonjs' };
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith('.ts')) return next(url, ctx);
    return { shortCircuit: true, format: 'commonjs', source: ts.transpileModule(
      readFileSync(new URL(url), 'utf8'),
      { compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
    ).outputText };
  },
});
