// Keep the standard predev checks and server options on Windows and Unix.
const { spawnSync } = require('node:child_process');
const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'dev', '--', ...process.argv.slice(2)], {
  env: { ...process.env, WHATSAPP_PROVIDER: 'baileys' }, stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
