import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';

// One local worker per server process. Pass text via stdin, never command arguments or logs.
function createWorker() {
  const python = process.env.PRESIDIO_PYTHON || resolve('..', '.venv',
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const child = spawn(python, ['-I', '-X', 'utf8', resolve('scripts/privacy/analyze.py')], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'],
    env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP },
  });
  const pending: Array<(value: string[] | null) => void> = [];
  const stop = () => {
    if (!child.killed) child.kill();
    while (pending.length) pending.shift()!(null);
    if (worker?.child === child) worker = undefined;
  };
  child.on('error', stop);
  child.on('exit', stop);
  child.stdin.on('error', stop);
  createInterface({ input: child.stdout }).on('line', line => {
    try {
      const result = JSON.parse(line);
      if (!Array.isArray(result) || !result.every(value => typeof value === 'string')) return stop();
      pending.shift()?.(result);
    } catch { stop(); }
  });
  return { child, pending, stop };
}

let worker: ReturnType<typeof createWorker> | undefined;
export function redactNames(values: string[]): Promise<string[] | null> {
  const current = worker ??= createWorker();
  if (current.pending.length >= 32) return Promise.resolve(null);
  return new Promise(resolve => {
    const timer = setTimeout(current.stop, 15000);
    current.pending.push(result => {
      clearTimeout(timer);
      resolve(result?.length === values.length ? result : null);
    });
    current.child.stdin.write(JSON.stringify(values) + '\n');
  });
}
