import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import path from 'node:path';

export interface DecoderStep {
  (ids: number[], position: number, scores?: number[]): Promise<{ token: number; scores: number[] }>;
}

// The Windows Node binding has no CUDA provider. Keep one ONNX GPU worker per
// backend process; the engine mutex serializes access to its attention cache.
export function createCudaWorker(modelDir: string) {
  const python = process.env.ASR_PYTHON || path.resolve('..', '.venv',
    process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const child = spawn(python, ['-I', '-X', 'utf8', path.resolve('scripts/asr/cuda.py'), modelDir], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'],
  });
  const lines = createInterface({ input: child.stdout });
  let closed = false;
  let pending: { resolve: (value: unknown) => void; reject: (error: Error) => void } | undefined;
  function close() {
    if (closed) return;
    closed = true;
    pending?.reject(new Error('ASR CUDA worker unavailable'));
    pending = undefined;
    child.kill();
  }
  child.on('error', close);
  child.on('exit', close);
  child.stdin.on('error', close);
  lines.on('close', close);
  lines.on('line', line => {
    try {
      pending?.resolve(JSON.parse(line));
      pending = undefined;
    } catch { close(); }
  });

  async function exchange(header: object, audio?: Float32Array) {
    if (closed || pending) throw new Error('ASR CUDA worker not ready');
    const timeout = setTimeout(close, 60_000);
    try {
      return await new Promise<unknown>((resolve, reject) => {
        pending = { resolve, reject };
        child.stdin.write(JSON.stringify(header) + '\n');
        if (audio) child.stdin.write(Buffer.from(audio.buffer, audio.byteOffset, audio.byteLength));
      });
    } finally {
      clearTimeout(timeout);
    }
  }

  const step: DecoderStep = async (ids, position, scores = []) => {
    const result = await exchange({ ids, position, scores }) as { token: number; scores: number[] };
    if (!Number.isInteger(result.token) || result.scores?.length !== scores.length) {
      throw new Error('Invalid CUDA decoder output');
    }
    return result;
  };
  async function encode(audio: Float32Array) {
    const result = await exchange({ samples: audio.length }, audio) as { encoded: boolean };
    if (!result.encoded) throw new Error('Invalid CUDA encoder output');
    return step;
  }
  return { encode, close, get closed() { return closed; } };
}
