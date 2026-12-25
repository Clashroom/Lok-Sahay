import { spawnSync } from 'node:child_process';
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd(), true);

// Opt in only for a user-managed development cluster, never an OS service.
const { LOCAL_PGDATA, LOCAL_PG_CTL = 'pg_ctl', DATABASE_URL } = process.env;
if (LOCAL_PGDATA) {
  const url = new URL(DATABASE_URL);
  if (url.hostname !== '127.0.0.1') throw new Error('LOCAL_PGDATA requires a loopback database');
  const run = (...args) => {
    const result = spawnSync(LOCAL_PG_CTL, ['-D', LOCAL_PGDATA, ...args], {
      stdio: 'inherit', windowsHide: true,
    });
    if (result.error) throw result.error;
    return result.status;
  };
  if (run('status') !== 0 && run('-l', LOCAL_PGDATA + '/server.log', '-o',
    '-h 127.0.0.1 -p ' + (url.port || '5432'), 'start') !== 0) {
    throw new Error('Could not start local PostgreSQL');
  }
}
