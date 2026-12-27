import fs from 'node:fs';
import path from 'node:path';
import * as ort from 'onnxruntime-node';
import { createCudaWorker, type DecoderStep } from './cuda';
import { chunkWaveform, decodeAudioTo16kMono, TARGET_SAMPLE_RATE } from './audio';
import { IndicTranscribeTokenizer, LANGUAGE_LABELS } from './tokenizer';

export type ExecutionProviderChoice = 'auto' | 'cuda' | 'dml' | 'cpu';

export interface TranscribeOptions {
  language?: string;
  chunkSeconds?: number;
  maxNewTokens?: number;
}

export interface LidCandidate {
  lang: string;
  tokenId: number;
  logit: number;
  probability: number;
}

export interface TranscribeResult {
  text: string;
  rawText: string;
  selectedLanguage: string;
  language: string;
  detectedLanguage: string;
  languageTokenId: number | null;
  promptTokenIds: number[];
  autoDetected: boolean;
  confidence: number | null;
  lidMargin: number | null;
  lidUncertain: boolean;
  lidCandidates: LidCandidate[];
  durationSec: number;
  latencyMs: number;
  chunks: number;
  executionProvider: string;
  decoderUsed: 'wav-native' | 'ffmpeg';
  model: 'indic-transcribe-core-fp16';
  isSilent?: boolean;
}

export interface AsrHealthStatus {
  ok: boolean;
  loaded: boolean;
  model: 'indic-transcribe-core-fp16';
  modelDir: string;
  executionProvider: string | null;
  configuredProvider: ExecutionProviderChoice;
  supportedLanguages: Array<{ code: string; label: string }>;
  error?: string;
}

const DECODER_LAYERS = 24;
const DECODER_HEADS = 8;
const DECODER_HEAD_DIM = 128;
const MAX_REPEAT_RUN = 10;
const LID_MIN_CONFIDENCE = 0.65;
const LID_MIN_MARGIN = 1.5;

interface Runtime {
  encode(samples: Float32Array): Promise<DecoderStep>;
  disposeChunk?(): void;
  close(): void;
  readonly closed?: boolean;
}

interface EngineState {
  modelDir: string;
  tokenizer: IndicTranscribeTokenizer;
  runtime: Runtime;
  executionProvider: 'cuda' | 'dml' | 'cpu';
  configuredProvider: ExecutionProviderChoice;
}

type GlobalWithAsr = typeof globalThis & {
  __indicTranscribeState?: EngineState;
  __indicTranscribeLoading?: Promise<EngineState>;
  __indicTranscribeQueue?: Promise<unknown>;
};

const g = globalThis as GlobalWithAsr;

function getModelDir(): string {
  const folder = 'indic-transcribe-core-fp16';
  const configured = process.env.INDIC_TRANSCRIBE_DIR?.trim();
  if (configured) {
    // Accept either the extraction root or the model folder itself.
    return fs.existsSync(path.join(configured, folder, 'tokenizer.json'))
      ? path.join(configured, folder) : configured;
  }
  const local = path.join(process.cwd(), 'models', folder);
  const candidates = [local];
  if (process.platform === 'win32') {
    candidates.push(path.join('L:/Ollama/models/asr/IndicTranscribe', folder));
    if (process.env.LOCALAPPDATA) candidates.push(path.join(process.env.LOCALAPPDATA, 'Lok-Sahay', folder));
  }
  return candidates.find(dir => fs.existsSync(path.join(dir, 'tokenizer.json'))) ?? local;
}

function getConfiguredProvider(): ExecutionProviderChoice {
  const raw = process.env.ASR_EXECUTION_PROVIDER?.trim().toLowerCase();
  if (raw === 'cuda' || raw === 'dml' || raw === 'auto') return raw;
  return 'cpu';
}

function assertModelFiles(modelDir: string): {
  encoderPath: string;
  decoderPath: string;
  tokenizerPath: string;
} {
  const required = [
    'encoder.fp16.onnx',
    'encoder.fp16.onnx.data',
    'decoder.fp16.onnx',
    'decoder.fp16.onnx.data',
    'tokenizer.json',
  ];
  for (const file of required) {
    const fullPath = path.join(modelDir, file);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Missing Indic-Transcribe model file: ${fullPath}`);
    }
  }
  return {
    encoderPath: path.join(modelDir, 'encoder.fp16.onnx'),
    decoderPath: path.join(modelDir, 'decoder.fp16.onnx'),
    tokenizerPath: path.join(modelDir, 'tokenizer.json'),
  };
}

function concatKv(pastData: Float32Array, newData: Float32Array) {
  const merged = new Float32Array(new ArrayBuffer((pastData.length + newData.length) * 4));
  merged.set(pastData, 0);
  merged.set(newData, pastData.length);
  return merged;
}

function argmax(logits: Float32Array): { index: number; value: number } {
  let bestIdx = 0;
  let bestVal = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < logits.length; i += 1) {
    const v = logits[i];
    if (v > bestVal) {
      bestVal = v;
      bestIdx = i;
    }
  }
  return { index: bestIdx, value: bestVal };
}

function disposeTensor(tensor: ort.Tensor | undefined): void {
  if (!tensor) return;
  const maybeDisposable = tensor as ort.Tensor & { dispose?: () => void };
  if (typeof maybeDisposable.dispose === 'function') {
    maybeDisposable.dispose();
  }
}

async function createNodeRuntime(
  encoderPath: string,
  decoderPath: string,
  ep: 'dml' | 'cpu',
): Promise<Runtime> {
  const options: ort.InferenceSession.SessionOptions = {
    executionProviders: [ep],
    graphOptimizationLevel: 'basic',
    enableCpuMemArena: true,
    enableMemPattern: ep === 'cpu',
  };
  const encoder = await ort.InferenceSession.create(encoderPath, options);
  try {
    const decoder = await ort.InferenceSession.create(decoderPath, options);
    let cross: Record<string, ort.Tensor> | undefined;
    const disposeChunk = () => {
      disposeTensor(cross?.cross_k);
      disposeTensor(cross?.cross_v);
      cross = undefined;
    };
    return {
      async encode(samples) {
        const audio = new ort.Tensor('float32', samples, [1, samples.length]);
        try {
          cross = await encoder.run({ audio });
          return nodeDecoder(decoder, cross.cross_k, cross.cross_v);
        } finally {
          disposeTensor(audio);
        }
      },
      disposeChunk,
      close() {
        disposeChunk();
        void encoder.release();
        void decoder.release();
      },
    };
  } catch (err) {
    await encoder.release();
    throw err;
  }
}

function cachedEngine(modelDir: string, provider: ExecutionProviderChoice) {
  const state = g.__indicTranscribeState;
  if (!state?.runtime || state.runtime.closed || state.modelDir !== modelDir || state.configuredProvider !== provider) return;
  // Next dev keeps sessions across reloads. Refresh the language list without reloading weights.
  if (!(state.tokenizer instanceof IndicTranscribeTokenizer)) {
    state.tokenizer = new IndicTranscribeTokenizer(modelDir);
  }
  return state;
}

export async function getIndicTranscribeEngine(cpuOnly = false): Promise<EngineState> {
  const modelDir = getModelDir();
  const configuredProvider = getConfiguredProvider();
  const cached = cachedEngine(modelDir, configuredProvider);
  if (cached && (!cpuOnly || cached.executionProvider === 'cpu')) return cached;

  if (g.__indicTranscribeLoading) {
    return g.__indicTranscribeLoading;
  }

  g.__indicTranscribeLoading = (async () => {
    const { encoderPath, decoderPath } = assertModelFiles(modelDir);
    const tokenizer = new IndicTranscribeTokenizer(modelDir);

    const candidates: EngineState['executionProvider'][] = cpuOnly || configuredProvider === 'cpu'
      ? ['cpu'] : configuredProvider === 'dml' ? ['dml', 'cpu'] : ['cuda', 'cpu'];

    let lastError: unknown = null;
    for (const ep of candidates) {
      let runtime: Runtime | undefined;
      try {
        runtime = ep === 'cuda' ? createCudaWorker(modelDir)
          : await createNodeRuntime(encoderPath, decoderPath, ep);
        // Exercise both graphs before reporting readiness, including CUDA DLLs and kernels.
        const step = await runtime.encode(new Float32Array(TARGET_SAMPLE_RATE));
        const prompt = tokenizer.getPrompt('en');
        const first = await step(prompt, 0);
        await step([first.token], prompt.length);
        runtime.disposeChunk?.();
        const state: EngineState = {
          modelDir,
          tokenizer,
          runtime,
          executionProvider: ep,
          configuredProvider,
        };
        g.__indicTranscribeState = state;
        return state;
      } catch (err) {
        runtime?.close();
        if (ep !== 'cpu') console.warn(`[ASR] ${ep} initialization failed; falling back to CPU.`);
        lastError = err;
      }
    }

    throw new Error(
      `Could not initialize Indic-Transcribe ONNX sessions: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`,
    );
  })().finally(() => {
    g.__indicTranscribeLoading = undefined;
  });

  return g.__indicTranscribeLoading;
}

async function runWithMutex<T>(task: () => Promise<T>): Promise<T> {
  const prev = g.__indicTranscribeQueue ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  g.__indicTranscribeQueue = prev.then(() => next, () => next);
  await prev;
  try {
    return await task();
  } finally {
    release();
  }
}

async function detectLanguage(step: DecoderStep, tokenizer: IndicTranscribeTokenizer) {
  const entries = [...tokenizer.promptTokenIdToLang];
  const { scores } = await step(tokenizer.getLidPrefix(), 0, entries.map(([id]) => id));
  const validEntries: Array<{ lang: string; tokenId: number; logit: number }> = [];

  for (const [index, [tokenId, langCode]] of entries.entries()) {
    const rawLogit = scores[index];
    if (typeof rawLogit === 'number' && Number.isFinite(rawLogit)) {
      validEntries.push({ lang: langCode, tokenId, logit: rawLogit });
    }
  }

  if (validEntries.length === 0) {
    return {
      lang: 'unknown',
      confidence: 0,
      margin: 0,
      uncertain: true,
      candidates: [],
    };
  }

  validEntries.sort((a, b) => b.logit - a.logit);
  const best = validEntries[0];
  const second = validEntries[1];
  const margin = second ? Number((best.logit - second.logit).toFixed(3)) : Number.POSITIVE_INFINITY;

  // Softmax confidence over supported language tokens only
  let expSum = 0;
  for (const entry of validEntries) {
    expSum += Math.exp(entry.logit - best.logit);
  }
  const candidates: LidCandidate[] = validEntries.slice(0, 5).map((entry) => ({
    lang: entry.lang,
    tokenId: entry.tokenId,
    logit: Number(entry.logit.toFixed(3)),
    probability: Number((expSum > 0 ? Math.exp(entry.logit - best.logit) / expSum : 0).toFixed(3)),
  }));
  const confidence = candidates[0]?.probability ?? 0;
  const uncertain =
    confidence < LID_MIN_CONFIDENCE || (Number.isFinite(margin) && margin < LID_MIN_MARGIN);

  return {
    lang: best.lang,
    confidence,
    margin: Number.isFinite(margin) ? margin : 0,
    uncertain,
    candidates,
  };
}

function nodeDecoder(
  decoder: ort.InferenceSession,
  crossK: ort.Tensor,
  crossV: ort.Tensor,
): DecoderStep {
  let pastKData = new Float32Array(0);
  let pastVData = new Float32Array(0);
  return async (currentIds, pastLen, scores = []) => {
    if (!pastLen) {
      pastKData = new Float32Array(0);
      pastVData = new Float32Array(0);
    }
    const inputIds = new ort.Tensor(
      'int64',
      BigInt64Array.from(currentIds.map((id) => BigInt(id))),
      [1, currentIds.length],
    );
    const pastK = new ort.Tensor(
      'float32',
      pastKData,
      [pastLen, DECODER_LAYERS, DECODER_HEADS, DECODER_HEAD_DIM],
    );
    const pastV = new ort.Tensor(
      'float32',
      pastVData,
      [pastLen, DECODER_LAYERS, DECODER_HEADS, DECODER_HEAD_DIM],
    );

    let outputs: Record<string, ort.Tensor> | undefined;
    try {
      outputs = await decoder.run({
        input_ids: inputIds, past_k: pastK, past_v: pastV, cross_k: crossK, cross_v: crossV,
      });
      const logits = outputs.logits.data as Float32Array;
      if (!scores.length) {
        pastKData = concatKv(pastKData, outputs.new_k.data as Float32Array);
        pastVData = concatKv(pastVData, outputs.new_v.data as Float32Array);
      }
      return { token: argmax(logits).index, scores: scores.map(id => logits[id]) };
    } finally {
      disposeTensor(inputIds);
      disposeTensor(pastK);
      disposeTensor(pastV);
      disposeTensor(outputs?.logits);
      disposeTensor(outputs?.new_k);
      disposeTensor(outputs?.new_v);
    }
  };
}

async function decodeChunkGreedy(
  decode: DecoderStep,
  tokenizer: IndicTranscribeTokenizer,
  lang: string,
  maxNewTokens: number,
): Promise<{ text: string; tokenCount: number }> {
  let currentIds = tokenizer.getPrompt(lang);
  let position = 0;
  const generated: number[] = [];
  let repeatRun = 0;
  let lastToken = -1;

  for (let step = 0; step < maxNewTokens; step += 1) {
    const { token: nextToken } = await decode(currentIds, position);
    position += currentIds.length;
    if (nextToken === tokenizer.eosId || nextToken === tokenizer.padId) {
      break;
    }

    if (nextToken === lastToken) {
      repeatRun += 1;
      if (repeatRun >= MAX_REPEAT_RUN) {
        break;
      }
    } else {
      lastToken = nextToken;
      repeatRun = 0;
    }

    generated.push(nextToken);
    currentIds = [nextToken];
  }

  return {
    text: tokenizer.decode(generated),
    tokenCount: generated.length,
  };
}

export async function getAsrHealth(): Promise<AsrHealthStatus> {
  const modelDir = getModelDir();
  const configuredProvider = getConfiguredProvider();

  try {
    assertModelFiles(modelDir);
    const loadedState = cachedEngine(modelDir, configuredProvider);
    const tokenizer = loadedState?.tokenizer ?? new IndicTranscribeTokenizer(modelDir);
    return {
      ok: true,
      loaded: Boolean(loadedState),
      model: 'indic-transcribe-core-fp16',
      modelDir,
      executionProvider: loadedState?.executionProvider ?? null,
      configuredProvider,
      supportedLanguages: tokenizer.supportedLanguages.map((code) => ({
        code,
        label: LANGUAGE_LABELS[code] ?? code,
      })),
    };
  } catch (error) {
    return {
      ok: false,
      loaded: false,
      model: 'indic-transcribe-core-fp16',
      modelDir,
      executionProvider: null,
      configuredProvider,
      supportedLanguages: [],
      error: error instanceof Error ? error.message : 'ASR health check failed.',
    };
  }
}

export async function transcribeAudioBuffer(
  audioBuffer: Buffer,
  options: TranscribeOptions = {},
): Promise<TranscribeResult> {
  const started = Date.now();
  const decoded = await decodeAudioTo16kMono(audioBuffer);

  if (decoded.isSilent || decoded.isTooShort) {
    const requested = (options.language ?? process.env.ASR_DEFAULT_LANG ?? 'auto')
      .trim()
      .toLowerCase();
    const isAutoSilent = requested === 'auto' || !requested;
    const resolved = isAutoSilent ? 'unknown' : requested;
    return {
      text: '',
      rawText: '',
      selectedLanguage: isAutoSilent ? 'auto' : requested,
      language: resolved,
      detectedLanguage: resolved,
      languageTokenId: null,
      promptTokenIds: [],
      autoDetected: isAutoSilent,
      confidence: null,
      lidMargin: null,
      lidUncertain: false,
      lidCandidates: [],
      durationSec: decoded.durationSec,
      latencyMs: Date.now() - started,
      chunks: 0,
      executionProvider: g.__indicTranscribeState?.executionProvider ?? getConfiguredProvider(),
      decoderUsed: decoded.decoderUsed,
      model: 'indic-transcribe-core-fp16',
      isSilent: true,
    };
  }

  const requestedRaw = (options.language ?? process.env.ASR_DEFAULT_LANG ?? 'auto')
    .trim()
    .toLowerCase();
  const isAuto = requestedRaw === '' || requestedRaw === 'auto';
  const selectedLanguage = isAuto ? 'auto' : requestedRaw;

  const chunkSeconds = Math.max(
    5,
    Math.min(30, options.chunkSeconds ?? Number(process.env.ASR_CHUNK_SECONDS ?? 25)),
  );
  const maxNewTokens = Math.max(
    32,
    Math.min(512, options.maxNewTokens ?? Number(process.env.ASR_MAX_NEW_TOKENS ?? 256)),
  );

  const chunks = chunkWaveform(decoded.waveform, chunkSeconds, 0.8);

  return runWithMutex(async () => {
    const state = await getIndicTranscribeEngine();
    if (!isAuto && !state.tokenizer.isSupported(requestedRaw)) {
      throw new Error(`Unsupported language "${requestedRaw}".`);
    }
    try {
      return await transcribeChunks(state);
    } catch (error) {
      if (state.executionProvider !== 'cuda') throw error;
      // A larger recording can exhaust VRAM even when startup warm-up passed.
      // Retry the whole utterance once so it never contains mixed/duplicate chunks.
      state.runtime.close();
      console.warn('[ASR] CUDA inference failed; switching to CPU.');
      return transcribeChunks(await getIndicTranscribeEngine(true));
    }
  });

  async function transcribeChunks(state: EngineState): Promise<TranscribeResult> {
    let resolvedLang = isAuto ? '' : requestedRaw;
    let detectedLanguage = isAuto ? 'unknown' : requestedRaw;
    let lidConfidence: number | null = null;
    let lidMargin: number | null = null;
    let lidUncertain = false;
    let lidCandidates: LidCandidate[] = [];
    let promptTokenIds: number[] = isAuto ? [] : state.tokenizer.getPrompt(requestedRaw);
    let languageTokenId: number | null = isAuto ? null : (promptTokenIds[3] ?? null);
    const chunkTexts: string[] = [];

    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      if (chunk.waveform.length < TARGET_SAMPLE_RATE * 0.15) continue;

      // Match the upstream encoder's minimum one-second, centred input.
      let samples = chunk.waveform;
      if (samples.length < TARGET_SAMPLE_RATE) {
        samples = new Float32Array(TARGET_SAMPLE_RATE);
        samples.set(chunk.waveform, Math.floor((TARGET_SAMPLE_RATE - chunk.waveform.length) / 2));
      }
      try {
        const step = await state.runtime.encode(samples);
        if (isAuto && i === 0) {
          const lid = await detectLanguage(step, state.tokenizer);
          detectedLanguage = lid.lang;
          lidConfidence = lid.confidence;
          lidMargin = lid.margin;
          lidUncertain = lid.uncertain;
          lidCandidates = lid.candidates;

          if (lid.lang === 'unknown' || !state.tokenizer.isSupported(lid.lang)) {
            return {
              text: '',
              rawText: '',
              selectedLanguage,
              language: 'unknown',
              detectedLanguage: 'unknown',
              languageTokenId: null,
              promptTokenIds: [],
              autoDetected: true,
              confidence: 0,
              lidMargin: 0,
              lidUncertain: true,
              lidCandidates: [],
              durationSec: decoded.durationSec,
              latencyMs: Date.now() - started,
              chunks: chunks.length,
              executionProvider: state.executionProvider,
              decoderUsed: decoded.decoderUsed,
              model: 'indic-transcribe-core-fp16',
            };
          }

          resolvedLang = lid.lang;
          promptTokenIds = state.tokenizer.getPrompt(resolvedLang);
          languageTokenId = promptTokenIds[3] ?? null;
        }

        const { text } = await decodeChunkGreedy(
          step,
          state.tokenizer,
          resolvedLang,
          maxNewTokens,
        );
        if (text) {
          chunkTexts.push(text);
        }
      } finally {
        state.runtime.disposeChunk?.();
      }
    }

    const rawText = chunkTexts.join(' ');
    const finalText = rawText.replace(/\s+/g, ' ').trim();
    const latencyMs = Date.now() - started;

    return {
      text: finalText,
      rawText,
      selectedLanguage,
      language: resolvedLang || 'unknown',
      detectedLanguage,
      languageTokenId,
      promptTokenIds,
      autoDetected: isAuto,
      confidence: lidConfidence,
      lidMargin,
      lidUncertain,
      lidCandidates,
      durationSec: decoded.durationSec,
      latencyMs,
      chunks: chunks.length,
      executionProvider: state.executionProvider,
      decoderUsed: decoded.decoderUsed,
      model: 'indic-transcribe-core-fp16',
    };
  }
}
