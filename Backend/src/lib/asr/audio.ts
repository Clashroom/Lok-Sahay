import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { safeTelemetryErrorCode, startChildObservation } from '../telemetry/tracing';

export const TARGET_SAMPLE_RATE = 16_000;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB safety limit
const SILENCE_RMS_THRESHOLD = 0.0015;
const MIN_AUDIO_SECONDS = 0.15;

export interface DecodedAudio {
  waveform: Float32Array;
  durationSec: number;
  rms: number;
  peak: number;
  isSilent: boolean;
  isTooShort: boolean;
  decoderUsed: 'wav-native' | 'ffmpeg';
}

export interface AudioChunk {
  index: number;
  startSec: number;
  endSec: number;
  waveform: Float32Array;
}

const require = createRequire(import.meta.url);

function resolveFfmpegPath(): string | null {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  try {
    const pkgPath = require('ffmpeg-static') as string | null;
    if (pkgPath && fs.existsSync(pkgPath)) {
      return pkgPath;
    }
  } catch {
    // Ignore resolution error; caller falls back or reports clear error.
  }
  return null;
}

function tryDecodeWav(buffer: Buffer): Float32Array | null {
  if (buffer.length < 44) return null;
  const riff = buffer.toString('ascii', 0, 4);
  const wave = buffer.toString('ascii', 8, 12);
  if (riff !== 'RIFF' || wave !== 'WAVE') return null;

  let offset = 12;
  let audioFormat = 0;
  let numChannels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let dataStart = -1;
  let dataSize = 0;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && bodyStart + 16 <= buffer.length) {
      audioFormat = buffer.readUInt16LE(bodyStart);
      numChannels = buffer.readUInt16LE(bodyStart + 2);
      sampleRate = buffer.readUInt32LE(bodyStart + 4);
      bitsPerSample = buffer.readUInt16LE(bodyStart + 14);
    } else if (chunkId === 'data') {
      dataStart = bodyStart;
      dataSize = Math.min(chunkSize, buffer.length - bodyStart);
      break;
    }

    offset = bodyStart + chunkSize + (chunkSize % 2);
  }

  if (
    dataStart < 0 ||
    dataSize <= 0 ||
    numChannels < 1 ||
    sampleRate < 8000 ||
    (audioFormat !== 1 && audioFormat !== 3)
  ) {
    return null;
  }

  const bytesPerSample = bitsPerSample / 8;
  if (!Number.isInteger(bytesPerSample) || bytesPerSample < 1) return null;

  const frameSize = bytesPerSample * numChannels;
  const totalFrames = Math.floor(dataSize / frameSize);
  if (totalFrames <= 0) return null;

  const mono = new Float32Array(totalFrames);

  for (let i = 0; i < totalFrames; i += 1) {
    let sum = 0;
    const frameOffset = dataStart + i * frameSize;
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sOffset = frameOffset + ch * bytesPerSample;
      let sample = 0;
      if (audioFormat === 3 && bitsPerSample === 32) {
        sample = buffer.readFloatLE(sOffset);
      } else if (audioFormat === 1 && bitsPerSample === 16) {
        sample = buffer.readInt16LE(sOffset) / 32768;
      } else if (audioFormat === 1 && bitsPerSample === 8) {
        sample = (buffer.readUInt8(sOffset) - 128) / 128;
      } else if (audioFormat === 1 && bitsPerSample === 24) {
        const b0 = buffer[sOffset];
        const b1 = buffer[sOffset + 1];
        const b2 = buffer[sOffset + 2];
        const raw = (b2 << 16) | (b1 << 8) | b0;
        const signed = raw & 0x800000 ? raw | 0xff000000 : raw;
        sample = signed / 8388608;
      } else if (audioFormat === 1 && bitsPerSample === 32) {
        sample = buffer.readInt32LE(sOffset) / 2147483648;
      } else {
        return null;
      }
      sum += Number.isFinite(sample) ? sample : 0;
    }
    mono[i] = sum / numChannels;
  }

  // Only use fast native WAV decoding when already at the target sample rate;
  // use ffmpeg for other sample rates so downsampling is properly anti-aliased.
  if (sampleRate !== TARGET_SAMPLE_RATE) {
    return null;
  }

  return mono;
}

async function decodeWithFfmpeg(buffer: Buffer): Promise<Float32Array> {
  const ffmpegPath = resolveFfmpegPath();
  if (!ffmpegPath) {
    throw new Error(
      'Audio format requires ffmpeg, but ffmpeg-static binary could not be found. Please upload a 16 kHz WAV file.',
    );
  }

  return new Promise<Float32Array>((resolve, reject) => {
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      'pipe:0',
      '-vn',
      '-ac',
      '1',
      '-ar',
      String(TARGET_SAMPLE_RATE),
      '-f',
      'f32le',
      'pipe:1',
    ];

    const proc = spawn(ffmpegPath, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const outChunks: Buffer[] = [];
    const errChunks: Buffer[] = [];
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        proc.kill('SIGKILL');
        reject(new Error('Audio decoding timed out.'));
      }
    }, 30_000);

    proc.stdout.on('data', (chunk: Buffer) => outChunks.push(chunk));
    proc.stderr.on('data', (chunk: Buffer) => errChunks.push(chunk));

    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Failed to spawn ffmpeg decoder: ${err.message}`));
      }
    });

    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      if (code !== 0) {
        const stderr = Buffer.concat(errChunks).toString('utf-8').trim();
        reject(
          new Error(
            stderr
              ? `Could not decode audio file: ${stderr}`
              : 'Unsupported or corrupted audio format.',
          ),
        );
        return;
      }

      const raw = Buffer.concat(outChunks);
      const byteLength = raw.length - (raw.length % 4);
      if (byteLength <= 0) {
        reject(new Error('Decoded audio contained no samples.'));
        return;
      }

      // Copy into an aligned ArrayBuffer for Float32Array safety
      const copy = new Uint8Array(byteLength);
      raw.copy(copy, 0, 0, byteLength);
      const samples = new Float32Array(copy.buffer, copy.byteOffset, byteLength / 4);
      for (let i = 0; i < samples.length; i += 1) {
        if (!Number.isFinite(samples[i])) {
          samples[i] = 0;
        }
      }
      resolve(samples);
    });

    proc.stdin.on('error', () => {
      // Ignore EPIPE when ffmpeg rejects malformed input early
    });
    proc.stdin.end(buffer);
  });
}

function computeAudioStats(waveform: Float32Array): {
  rms: number;
  peak: number;
  isSilent: boolean;
  isTooShort: boolean;
} {
  if (waveform.length === 0) {
    return { rms: 0, peak: 0, isSilent: true, isTooShort: true };
  }

  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < waveform.length; i += 1) {
    const v = waveform[i];
    const abs = Math.abs(v);
    if (abs > peak) peak = abs;
    sumSq += v * v;
  }

  const rms = Math.sqrt(sumSq / waveform.length);
  const durationSec = waveform.length / TARGET_SAMPLE_RATE;

  return {
    rms,
    peak,
    isSilent: rms < SILENCE_RMS_THRESHOLD || peak < 0.005,
    isTooShort: durationSec < MIN_AUDIO_SECONDS,
  };
}

export async function decodeAudioTo16kMono(buffer: Buffer): Promise<DecodedAudio> {
  const startedAt = Date.now();
  const decodeSpan = startChildObservation('audio-decoding', 'span', {
    metadata: { inputBytes: buffer?.length ?? 0 },
  });

  try {
    if (!buffer || buffer.length === 0) {
      throw new Error('Uploaded audio file is empty.');
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      throw new Error(`Audio file exceeds ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB limit.`);
    }

    const wavSamples = tryDecodeWav(buffer);
    const waveform = wavSamples ?? (await decodeWithFfmpeg(buffer));
    const decoderUsed = wavSamples ? 'wav-native' : 'ffmpeg';

    const stats = computeAudioStats(waveform);
    const durationSec = Number((waveform.length / TARGET_SAMPLE_RATE).toFixed(2));

    decodeSpan.update({
      metadata: {
        decoderUsed,
        durationSec,
        isSilent: stats.isSilent,
        isTooShort: stats.isTooShort,
        latencyMs: Date.now() - startedAt,
      },
    });
    decodeSpan.end();

    return {
      waveform,
      durationSec,
      rms: Number(stats.rms.toFixed(5)),
      peak: Number(stats.peak.toFixed(5)),
      isSilent: stats.isSilent,
      isTooShort: stats.isTooShort,
      decoderUsed,
    };
  } catch (err) {
    decodeSpan.update({
      level: 'ERROR',
      statusMessage: safeTelemetryErrorCode(err),
      metadata: {
        errorCode: safeTelemetryErrorCode(err),
        latencyMs: Date.now() - startedAt,
      },
    });
    decodeSpan.end();
    throw err;
  }
}

/**
 * Splits long audio waveforms into chunks with quiet-boundary search so words
 * aren't clipped unnecessarily while keeping decoder/encoder memory bounded.
 */
export function chunkWaveform(
  waveform: Float32Array,
  chunkSeconds = 25,
  overlapSeconds = 0.8,
): AudioChunk[] {
  const maxSamples = Math.max(TARGET_SAMPLE_RATE * 5, Math.round(chunkSeconds * TARGET_SAMPLE_RATE));
  const overlapSamples = Math.round(overlapSeconds * TARGET_SAMPLE_RATE);

  if (waveform.length <= maxSamples) {
    return [
      {
        index: 0,
        startSec: 0,
        endSec: Number((waveform.length / TARGET_SAMPLE_RATE).toFixed(2)),
        waveform,
      },
    ];
  }

  const chunks: AudioChunk[] = [];
  let start = 0;
  let index = 0;

  while (start < waveform.length) {
    let end = Math.min(waveform.length, start + maxSamples);

    if (end < waveform.length) {
      // Search backwards within a 2.5s window for the lowest-energy 100ms frame
      const searchWindow = Math.min(Math.round(2.5 * TARGET_SAMPLE_RATE), maxSamples / 3);
      const frameLen = Math.round(0.1 * TARGET_SAMPLE_RATE);
      let bestPos = end;
      let bestEnergy = Number.POSITIVE_INFINITY;

      for (let pos = end - frameLen; pos >= end - searchWindow; pos -= frameLen) {
        if (pos <= start + TARGET_SAMPLE_RATE * 4) break;
        let energy = 0;
        for (let j = pos; j < pos + frameLen && j < waveform.length; j += 1) {
          const s = waveform[j];
          energy += s * s;
        }
        if (energy < bestEnergy) {
          bestEnergy = energy;
          bestPos = pos + Math.round(frameLen / 2);
        }
      }
      end = bestPos;
    }

    const slice = waveform.subarray(start, end);
    chunks.push({
      index,
      startSec: Number((start / TARGET_SAMPLE_RATE).toFixed(2)),
      endSec: Number((end / TARGET_SAMPLE_RATE).toFixed(2)),
      waveform: new Float32Array(slice),
    });

    if (end >= waveform.length) break;
    start = Math.max(start + TARGET_SAMPLE_RATE, end - overlapSamples);
    index += 1;
  }

  return chunks;
}
