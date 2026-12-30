import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import type { Readable, Writable } from 'node:stream';

export type PresidioFailureReason =
  | 'PYTHON_MISSING'
  | 'WORKER_EXITED'
  | 'WORKER_TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'QUEUE_FULL'
  | 'WORKER_ERROR';

export interface PresidioHealthResult {
  ok: boolean;
  status: 'HEALTHY' | 'UNAVAILABLE';
  reason?: PresidioFailureReason;
  checkedAt: string;
  lastSuccessAt: string | null;
  latencyMs: number;
}

const MAX_PENDING_REQUESTS = 32;
const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;
const DEFAULT_STARTUP_TIMEOUT_MS = 45_000;
const DEFAULT_HEALTH_TIMEOUT_MS = 30_000;
const HEALTH_CACHE_TTL_MS = 15_000;
const STARTUP_FAILURE_COOLDOWN_MS = 5_000;
const MAX_TRANSIENT_RETRIES = 1;

interface PendingItem {
  expectedLength: number;
  finish: (value: string[] | null, reason?: PresidioFailureReason) => void;
}

interface WorkerState {
  python: string;
  child: ChildProcessByStdio<Writable, Readable, null>;
  pending: PendingItem[];
  ready: boolean;
  stopped: boolean;
  stop: (reason?: PresidioFailureReason) => void;
}

let worker: WorkerState | undefined;
let lastFailureReason: PresidioFailureReason | undefined;
let lastFailureAt = 0;
let lastSuccessAt: string | null = null;
let lastHealth: PresidioHealthResult | undefined;
let lastHealthExpiresAt = 0;
let inFlightHealth: Promise<PresidioHealthResult> | undefined;

function resolvePythonExecutable(): string {
  const configured = process.env.PRESIDIO_PYTHON?.trim();
  if (configured) return configured;
  return resolve(
    process.cwd(),
    '..',
    '.venv',
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
  );
}

function isExplicitPath(target: string): boolean {
  return target.includes('/') || target.includes('\\') || /^[A-Za-z]:/.test(target);
}

function resolveWorkerScript(): string {
  return resolve(process.cwd(), 'scripts/privacy/analyze.py');
}

function recordOutcome(ok: boolean, latencyMs: number, reason?: PresidioFailureReason): void {
  const checkedAt = new Date().toISOString();
  if (ok) {
    lastFailureReason = undefined;
    lastFailureAt = 0;
    lastSuccessAt = checkedAt;
    lastHealth = { ok: true, status: 'HEALTHY', checkedAt, lastSuccessAt, latencyMs };
    lastHealthExpiresAt = Date.now() + HEALTH_CACHE_TTL_MS;
    return;
  }
  const safeReason = reason ?? lastFailureReason ?? 'WORKER_ERROR';
  lastFailureReason = safeReason;
  lastFailureAt = Date.now();
  lastHealth = { ok: false, status: 'UNAVAILABLE', reason: safeReason, checkedAt, lastSuccessAt, latencyMs };
  lastHealthExpiresAt = Date.now() + HEALTH_CACHE_TTL_MS;
}

// One local worker per server process. Pass text via stdin, never command arguments or logs.
function createWorker(): WorkerState | null {
  const python = resolvePythonExecutable();
  if (isExplicitPath(python) && !existsSync(python)) {
    lastFailureReason = 'PYTHON_MISSING';
    lastFailureAt = Date.now();
    return null;
  }

  const script = resolveWorkerScript();
  if (!existsSync(script)) {
    lastFailureReason = 'WORKER_ERROR';
    lastFailureAt = Date.now();
    return null;
  }

  let child: ChildProcessByStdio<Writable, Readable, null>;
  try {
    child = spawn(python, ['-I', '-X', 'utf8', script], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
      env: {
        NODE_ENV: process.env.NODE_ENV,
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        TEMP: process.env.TEMP,
        TMP: process.env.TMP,
        LOCALAPPDATA: process.env.LOCALAPPDATA,
      },
    });
  } catch {
    lastFailureReason = 'PYTHON_MISSING';
    lastFailureAt = Date.now();
    return null;
  }

  const pending: PendingItem[] = [];
  const state: WorkerState = {
    python,
    child,
    pending,
    ready: false,
    stopped: false,
    stop: (reason: PresidioFailureReason = 'WORKER_EXITED') => {
      if (state.stopped) return;
      state.stopped = true;
      lastFailureReason = reason;
      lastFailureAt = Date.now();
      try {
        if (!child.killed) child.kill();
      } catch { /* ignore cleanup error */ }
      while (pending.length) {
        pending.shift()!.finish(null, reason);
      }
      if (worker === state) worker = undefined;
    },
  };

  child.on('error', () => state.stop('PYTHON_MISSING'));
  child.on('exit', () => state.stop('WORKER_EXITED'));
  child.stdin.on('error', () => state.stop('WORKER_EXITED'));

  createInterface({ input: child.stdout }).on('line', line => {
    try {
      const result: unknown = JSON.parse(line);
      if (!Array.isArray(result) || !result.every(value => typeof value === 'string')) {
        state.stop('INVALID_RESPONSE');
        return;
      }
      const next = pending.shift();
      if (!next) return;
      if (result.length !== next.expectedLength) {
        next.finish(null, 'INVALID_RESPONSE');
        return;
      }
      state.ready = true;
      next.finish(result);
    } catch {
      state.stop('INVALID_RESPONSE');
    }
  });

  return state;
}

function runAttempt(
  values: string[],
  timeoutMs: number,
): Promise<{ result: string[] | null; reason?: PresidioFailureReason; wasReady: boolean }> {
  const configuredPython = resolvePythonExecutable();
  if (worker && worker.python !== configuredPython) {
    worker.stop('WORKER_EXITED');
  }
  const current = worker ??= createWorker() ?? undefined;
  if (!current) {
    return Promise.resolve({
      result: null,
      reason: lastFailureReason ?? 'PYTHON_MISSING',
      wasReady: false,
    });
  }
  if (current.pending.length >= MAX_PENDING_REQUESTS) {
    return Promise.resolve({
      result: null,
      reason: 'QUEUE_FULL',
      wasReady: current.ready,
    });
  }

  const wasReady = current.ready;
  const effectiveTimeoutMs = wasReady ? timeoutMs : Math.max(timeoutMs, DEFAULT_STARTUP_TIMEOUT_MS);
  return new Promise(resolvePromise => {
    let settled = false;
    const finish = (value: string[] | null, reason?: PresidioFailureReason) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({ result: value, reason, wasReady });
    };

    const timer = setTimeout(() => {
      current.stop('WORKER_TIMEOUT');
      finish(null, 'WORKER_TIMEOUT');
    }, effectiveTimeoutMs);

    current.pending.push({ expectedLength: values.length, finish });

    try {
      current.child.stdin.write(JSON.stringify(values) + '\n');
    } catch {
      current.stop('WORKER_EXITED');
      finish(null, 'WORKER_EXITED');
    }
  });
}

async function redactWithTimeout(
  values: string[],
  timeoutMs: number,
  allowRetry: boolean,
  bypassCooldown = false,
): Promise<{ result: string[] | null; reason?: PresidioFailureReason; latencyMs: number }> {
  const start = Date.now();
  if (values.length === 0) {
    return { result: [], latencyMs: 0 };
  }

  // Avoid spawn-looping a missing/broken Python environment on every incoming request.
  if (!bypassCooldown && !worker && lastFailureReason === 'PYTHON_MISSING' && Date.now() - lastFailureAt < STARTUP_FAILURE_COOLDOWN_MS) {
    return { result: null, reason: 'PYTHON_MISSING', latencyMs: Date.now() - start };
  }

  const maxAttempts = allowRetry ? 1 + MAX_TRANSIENT_RETRIES : 1;
  let lastReason: PresidioFailureReason | undefined;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const { result, reason, wasReady } = await runAttempt(values, timeoutMs);
    if (result !== null) {
      const latencyMs = Date.now() - start;
      recordOutcome(true, latencyMs);
      return { result, latencyMs };
    }
    lastReason = reason;
    // Retry once only if a previously healthy worker crashed/restarted mid-flight.
    const transient = wasReady && (reason === 'WORKER_EXITED' || reason === 'INVALID_RESPONSE');
    if (!transient) break;
  }

  const latencyMs = Date.now() - start;
  recordOutcome(false, latencyMs, lastReason);
  return { result: null, reason: lastReason ?? 'WORKER_ERROR', latencyMs };
}

export async function redactNames(values: string[]): Promise<string[] | null> {
  const { result } = await redactWithTimeout(values, DEFAULT_REQUEST_TIMEOUT_MS, true);
  return result;
}

export function getLastPresidioFailureReason(): PresidioFailureReason | undefined {
  return lastFailureReason;
}

export async function checkPresidioHealth(options?: {
  force?: boolean;
  timeoutMs?: number;
}): Promise<PresidioHealthResult> {
  const force = Boolean(options?.force);
  if (!force && lastHealth && Date.now() < lastHealthExpiresAt) {
    return lastHealth;
  }
  if (inFlightHealth) {
    return inFlightHealth;
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;
  inFlightHealth = (async () => {
    const start = Date.now();
    // Fast pre-check when explicit Python path is missing so health checks never hang.
    const python = resolvePythonExecutable();
    if (isExplicitPath(python) && !existsSync(python)) {
      recordOutcome(false, Date.now() - start, 'PYTHON_MISSING');
      return lastHealth!;
    }

    const { result, reason, latencyMs } = await redactWithTimeout(
      ['A synthetic pothole near bus stand 4.'],
      timeoutMs,
      false,
      force,
    );
    if (result !== null) {
      return lastHealth ?? {
        ok: true,
        status: 'HEALTHY',
        checkedAt: new Date().toISOString(),
        lastSuccessAt,
        latencyMs,
      };
    }
    return lastHealth ?? {
      ok: false,
      status: 'UNAVAILABLE',
      reason: reason ?? 'WORKER_ERROR',
      checkedAt: new Date().toISOString(),
      lastSuccessAt,
      latencyMs,
    };
  })().finally(() => {
    inFlightHealth = undefined;
  });

  return inFlightHealth;
}

