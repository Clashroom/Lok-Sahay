import fs from 'node:fs';
import path from 'node:path';
import * as ort from 'onnxruntime-node';
import { chunkWaveform, decodeAudioTo16kMono, TARGET_SAMPLE_RATE } from './audio';
import { IndicTranscribeTokenizer, LANGUAGE_LABELS } from './tokenizer';
import { safeTelemetryErrorCode, startChildObservation } from '../telemetry/tracing';

export type ExecutionProviderChoice = 'auto' | 'dml' | 'cpu';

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

interface EngineState {
  modelDir: string;
  tokenizer: IndicTranscribeTokenizer;
  encoder: ort.InferenceSession;
  decoder: ort.InferenceSession;
  executionProvider: string;
  configuredProvider: ExecutionProviderChoice;
}

type GlobalWithAsr = typeof globalThis & {
  __indicTranscribeState?: EngineState;
  __indicTranscribeLoading?: Promise<EngineState>;
  __indicTranscribeQueue?: Promise<unknown>;
};

const g = globalThis as GlobalWithAsr;

function getModelDir(): string {
  return (
    process.env.INDIC_TRANSCRIBE_DIR?.trim() ||
    path.join(process.cwd(), 'models', 'indic-transcribe-core-fp16')
  );
}

function getConfiguredProvider(): ExecutionProviderChoice {
  const raw = (process.env.ASR_EXECUTION_PROVIDER ?? 'auto').trim().toLowerCase();
  if (raw === 'dml' || raw === 'cpu') return raw;
  return 'auto';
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

function concatKv(
  pastData: Float32Array,
  pastLen: number,
  newData: Float32Array,
  newLen: number,
): { data: Float32Array<ArrayBuffer>; len: number } {
  const merged = new Float32Array(new ArrayBuffer((pastData.length + newData.length) * 4));
  merged.set(pastData, 0);
  merged.set(newData, pastData.length);
  return { data: merged, len: pastLen + newLen };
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

async function createSessionPair(
  encoderPath: string,
  decoderPath: string,
  ep: 'dml' | 'cpu',
): Promise<{ encoder: ort.InferenceSession; decoder: ort.InferenceSession }> {
  const options: ort.InferenceSession.SessionOptions = {
    executionProviders: [ep],
    graphOptimizationLevel: 'basic',
    enableCpuMemArena: true,
    enableMemPattern: ep === 'cpu',
  };
  const encoder = await ort.InferenceSession.create(encoderPath, options);
  try {
    const decoder = await ort.InferenceSession.create(decoderPath, options);
    return { encoder, decoder };
  } catch (err) {
    await encoder.release();
    throw err;
  }
}

export async function getIndicTranscribeEngine(): Promise<EngineState> {
  const modelDir = getModelDir();
  const configuredProvider = getConfiguredProvider();

  if (
    g.__indicTranscribeState &&
    g.__indicTranscribeState.modelDir === modelDir &&
    g.__indicTranscribeState.configuredProvider === configuredProvider
  ) {
    return g.__indicTranscribeState;
  }

  if (g.__indicTranscribeLoading) {
    return g.__indicTranscribeLoading;
  }

  g.__indicTranscribeLoading = (async () => {
    const { encoderPath, decoderPath } = assertModelFiles(modelDir);
    const tokenizer = new IndicTranscribeTokenizer(modelDir);

    const candidates: Array<'dml' | 'cpu'> =
      configuredProvider === 'cpu'
        ? ['cpu']
        : configuredProvider === 'dml'
          ? ['dml', 'cpu']
          : ['dml', 'cpu'];

    let lastError: unknown = null;
    for (const ep of candidates) {
      try {
        const { encoder, decoder } = await createSessionPair(encoderPath, decoderPath, ep);
        const state: EngineState = {
          modelDir,
          tokenizer,
          encoder,
          decoder,
          executionProvider: ep,
          configuredProvider,
        };
        g.__indicTranscribeState = state;
        return state;
      } catch (err) {
        lastError = err;
        console.warn(`[ASR] Failed to initialize Indic-Transcribe with EP="${ep}":`, err);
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

async function detectLanguageFromCrossKv(
  decoder: ort.InferenceSession,
  tokenizer: IndicTranscribeTokenizer,
  crossK: ort.Tensor,
  crossV: ort.Tensor,
): Promise<{
  lang: string;
  confidence: number;
  margin: number;
  uncertain: boolean;
  candidates: LidCandidate[];
}> {
  const prefix = tokenizer.getLidPrefix();
  const inputIds = new ort.Tensor(
    'int64',
    BigInt64Array.from(prefix.map((id) => BigInt(id))),
    [1, prefix.length],
  );
  const emptyK = new ort.Tensor(
    'float32',
    new Float32Array(0),
    [0, DECODER_LAYERS, DECODER_HEADS, DECODER_HEAD_DIM],
  );
  const emptyV = new ort.Tensor(
    'float32',
    new Float32Array(0),
    [0, DECODER_LAYERS, DECODER_HEADS, DECODER_HEAD_DIM],
  );

  let outputs: Record<string, ort.Tensor> | null = null;
  try {
    outputs = await decoder.run({
      input_ids: inputIds,
      past_k: emptyK,
      past_v: emptyV,
      cross_k: crossK,
      cross_v: crossV,
    });
    const logits = outputs.logits.data as Float32Array;
    const validEntries: Array<{ lang: string; tokenId: number; logit: number }> = [];

    for (const [tokenId, langCode] of tokenizer.promptTokenIdToLang.entries()) {
      const rawLogit = logits[tokenId];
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
  } finally {
    disposeTensor(inputIds);
    disposeTensor(emptyK);
    disposeTensor(emptyV);
    if (outputs) {
      disposeTensor(outputs.logits);
      disposeTensor(outputs.new_k);
      disposeTensor(outputs.new_v);
    }
  }
}

async function decodeChunkGreedy(
  decoder: ort.InferenceSession,
  tokenizer: IndicTranscribeTokenizer,
  crossK: ort.Tensor,
  crossV: ort.Tensor,
  lang: string,
  maxNewTokens: number,
): Promise<{ text: string; tokenCount: number }> {
  const promptIds = tokenizer.getPrompt(lang);
  let pastKData: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));
  let pastVData: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(0));
  let pastLen = 0;

  let currentIds = promptIds;
  const generated: number[] = [];
  let repeatRun = 0;
  let lastToken = -1;

  for (let step = 0; step < maxNewTokens; step += 1) {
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

    const outputs = await decoder.run({
      input_ids: inputIds,
      past_k: pastK,
      past_v: pastV,
      cross_k: crossK,
      cross_v: crossV,
    });

    const logits = outputs.logits.data as Float32Array;
    const newKData = outputs.new_k.data as Float32Array;
    const newVData = outputs.new_v.data as Float32Array;
    const newLen = Number(outputs.new_k.dims[0]);

    const { index: nextToken } = argmax(logits);

    // Copy KV out before disposing ORT tensors
    const mergedK = concatKv(pastKData, pastLen, newKData, newLen);
    const mergedV = concatKv(pastVData, pastLen, newVData, newLen);

    disposeTensor(inputIds);
    disposeTensor(pastK);
    disposeTensor(pastV);
    disposeTensor(outputs.logits);
    disposeTensor(outputs.new_k);
    disposeTensor(outputs.new_v);

    pastKData = mergedK.data;
    pastVData = mergedV.data;
    pastLen = mergedK.len;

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
    const loadedState = g.__indicTranscribeState;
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
    const finalObs = startChildObservation('transcription-final', 'event', {
      statusMessage: 'silent_or_short',
      metadata: {
        status: 'silent_or_short',
        language: resolved,
        decoderUsed: decoded.decoderUsed,
        durationSec: decoded.durationSec,
        chunks: 0,
        latencyMs: Date.now() - started,
      },
    });
    finalObs.end();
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

  const state = await getIndicTranscribeEngine();
  const requestedRaw = (options.language ?? process.env.ASR_DEFAULT_LANG ?? 'auto')
    .trim()
    .toLowerCase();
  const isAuto = requestedRaw === '' || requestedRaw === 'auto';
  const selectedLanguage = isAuto ? 'auto' : requestedRaw;

  if (!isAuto && !state.tokenizer.isSupported(requestedRaw)) {
    throw new Error(
      `Unsupported language "${requestedRaw}". Supported: ${state.tokenizer.supportedLanguages.join(', ')}`,
    );
  }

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
    let resolvedLang = isAuto ? '' : requestedRaw;
    let detectedLanguage = isAuto ? 'unknown' : requestedRaw;
    let lidConfidence: number | null = null;
    let lidMargin: number | null = null;
    let lidUncertain = false;
    let lidCandidates: LidCandidate[] = [];
    let promptTokenIds: number[] = isAuto ? [] : state.tokenizer.getPrompt(requestedRaw);
    let languageTokenId: number | null = isAuto ? null : (promptTokenIds[3] ?? null);
    const chunkTexts: string[] = [];
    let totalTokensGenerated = 0;

    const inferenceStartedAt = Date.now();
    const inferenceSpan = startChildObservation('encoder-decoder-inference', 'span', {
      metadata: {
        model: 'indic-transcribe-core-fp16',
        executionProvider: state.executionProvider,
        chunks: chunks.length,
        mode: isAuto ? 'auto' : 'manual',
      },
    });

    try {
      for (let i = 0; i < chunks.length; i += 1) {
        const chunk = chunks[i];
        if (chunk.waveform.length < TARGET_SAMPLE_RATE * 0.15) continue;

        const audioTensor = new ort.Tensor('float32', chunk.waveform, [1, chunk.waveform.length]);
        let encOut: Record<string, ort.Tensor> | null = null;

        try {
          encOut = await state.encoder.run({ audio: audioTensor });
          const crossK = encOut.cross_k;
          const crossV = encOut.cross_v;

          if (isAuto && i === 0) {
            const lidStartedAt = Date.now();
            const lidSpan = startChildObservation('language-identification', 'span');
            const lid = await detectLanguageFromCrossKv(
              state.decoder,
              state.tokenizer,
              crossK,
              crossV,
            );
            detectedLanguage = lid.lang;
            lidConfidence = lid.confidence;
            lidMargin = lid.margin;
            lidUncertain = lid.uncertain;
            lidCandidates = lid.candidates;
            lidSpan.update({
              level: lid.uncertain ? 'WARNING' : 'DEFAULT',
              statusMessage: lid.lang === 'unknown' ? 'lid_unknown' : lid.uncertain ? 'lid_uncertain' : 'lid_ok',
              metadata: {
                detectedLanguage: lid.lang,
                confidence: lid.confidence,
                lidMargin: lid.margin,
                lidUncertain: lid.uncertain,
                topCandidates: lid.candidates.slice(0, 3).map((c) => `${c.lang}:${c.probability}`).join(','),
                latencyMs: Date.now() - lidStartedAt,
              },
            });
            lidSpan.end();

            if (lid.lang === 'unknown' || !state.tokenizer.isSupported(lid.lang)) {
              console.warn(
                `[ASR] LID could not determine a valid language (decoder=${decoded.decoderUsed}, duration=${decoded.durationSec}s).`,
              );
              inferenceSpan.update({
                level: 'WARNING',
                statusMessage: 'lid_unknown',
                metadata: {
                  latencyMs: Date.now() - inferenceStartedAt,
                  language: 'unknown',
                },
              });
              inferenceSpan.end();
              const finalObs = startChildObservation('transcription-final', 'event', {
                level: 'WARNING',
                statusMessage: 'lid_unknown',
                metadata: {
                  status: 'lid_unknown',
                  language: 'unknown',
                  detectedLanguage: 'unknown',
                  lidUncertain: true,
                  executionProvider: state.executionProvider,
                  decoderUsed: decoded.decoderUsed,
                  chunks: chunks.length,
                  latencyMs: Date.now() - started,
                },
              });
              finalObs.end();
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

            if (lid.uncertain) {
              console.warn(
                `[ASR] Uncertain LID detected="${lid.lang}" (conf=${lid.confidence}, margin=${lid.margin}) top=${JSON.stringify(lid.candidates)}`,
              );
            }
          }

          const { text, tokenCount } = await decodeChunkGreedy(
            state.decoder,
            state.tokenizer,
            crossK,
            crossV,
            resolvedLang,
            maxNewTokens,
          );
          totalTokensGenerated += tokenCount;
          if (text) {
            chunkTexts.push(text);
          }
        } finally {
          disposeTensor(audioTensor);
          if (encOut) {
            disposeTensor(encOut.cross_k);
            disposeTensor(encOut.cross_v);
          }
        }
      }

      inferenceSpan.update({
        metadata: {
          language: resolvedLang || 'unknown',
          languageTokenId,
          chunks: chunks.length,
          totalTokensGenerated,
          executionProvider: state.executionProvider,
          latencyMs: Date.now() - inferenceStartedAt,
        },
      });
      inferenceSpan.end();
    } catch (err) {
      inferenceSpan.update({
        level: 'ERROR',
        statusMessage: safeTelemetryErrorCode(err),
        metadata: {
          errorCode: safeTelemetryErrorCode(err),
          latencyMs: Date.now() - inferenceStartedAt,
        },
      });
      inferenceSpan.end();
      throw err;
    }

    const rawText = chunkTexts.join(' ');
    const finalText = rawText.replace(/\s+/g, ' ').trim();
    const latencyMs = Date.now() - started;

    const finalObs = startChildObservation('transcription-final', 'event', {
      statusMessage: 'success',
      metadata: {
        status: 'success',
        language: resolvedLang || 'unknown',
        detectedLanguage,
        languageTokenId,
        confidence: lidConfidence,
        lidMargin,
        lidUncertain,
        executionProvider: state.executionProvider,
        decoderUsed: decoded.decoderUsed,
        chunks: chunks.length,
        durationSec: decoded.durationSec,
        textLength: finalText.length,
        latencyMs,
      },
    });
    finalObs.end();

    console.info(
      `[ASR] mode=${isAuto ? 'auto' : 'manual'} selected=${selectedLanguage} detected=${detectedLanguage} langTokenId=${languageTokenId} prompt=${JSON.stringify(promptTokenIds)} conf=${lidConfidence} margin=${lidMargin} uncertain=${lidUncertain} decoder=${decoded.decoderUsed} duration=${decoded.durationSec}s latency=${latencyMs}ms textLen=${finalText.length}`,
    );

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
  });
}
