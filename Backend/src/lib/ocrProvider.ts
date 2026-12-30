export type OcrProviderKind =
  | 'indicocr'
  | 'ollama-vision'
  | 'openai-compatible-vision'
  | 'tesseract'
  | 'paddleocr'
  | 'disabled';

export type OcrLanguageHint = 'auto' | 'mr' | 'hi' | 'en';

export interface OcrConfig {
  provider: OcrProviderKind;
  model: string;
  baseUrl: string;
  languageHint: OcrLanguageHint;
  apiKey?: string;
}

export interface OcrPageInput {
  bytes: Buffer;
  mimeType: string;
  pageNumber: number;
}

export interface OcrResult {
  text: string;
  confidence: number | null;
  provider: OcrProviderKind;
  model: string;
}

export class OcrDisabledError extends Error {
  constructor() {
    super('OCR provider is disabled.');
    this.name = 'OcrDisabledError';
  }
}

export class OcrUnavailableError extends Error {
  code: string;
  constructor(message: string, code = 'OCR_UNAVAILABLE') {
    super(message);
    this.name = 'OcrUnavailableError';
    this.code = code;
  }
}

export function getOcrConfig(): OcrConfig {
  const rawProvider = (process.env.OCR_PROVIDER || 'indicocr').trim().toLowerCase();
  const provider: OcrProviderKind = (
    ['indicocr', 'ollama-vision', 'openai-compatible-vision', 'tesseract', 'paddleocr', 'disabled'].includes(rawProvider)
      ? rawProvider
      : 'indicocr'
  ) as OcrProviderKind;

  const rawLang = (process.env.OCR_LANG_HINT || 'auto').trim().toLowerCase();
  const languageHint: OcrLanguageHint = (
    ['auto', 'mr', 'hi', 'en'].includes(rawLang) ? rawLang : 'auto'
  ) as OcrLanguageHint;

  const ollamaUrl = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').trim();
  const baseUrl =
    process.env.OCR_BASE_URL?.trim() ||
    (provider === 'ollama-vision'
      ? ollamaUrl
      : provider === 'openai-compatible-vision'
        ? (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').trim()
        : 'http://127.0.0.1:8008');

  return {
    provider,
    model: (process.env.OCR_MODEL || (provider === 'ollama-vision' ? 'qwen2.5vl:3b' : 'ai4bharat/indicocr')).trim(),
    baseUrl,
    languageHint,
    apiKey: (process.env.OCR_API_KEY || (provider === 'openai-compatible-vision' ? process.env.OPENAI_API_KEY : '') || '').trim(),
  };
}

function cleanBaseUrl(raw: string, fallback: string): string {
  return (raw || fallback).trim().replace(/\/+$/, '');
}

const OCR_SYSTEM_PROMPT =
  'Transcribe all visible text from this scanned postal letter accurately in its original language (English, Hindi, or Marathi Devanagari). Preserve paragraphs and line breaks. Do not summarize, translate, or add commentary. Output only the extracted text.';

async function extractWithHttpService(
  cfg: OcrConfig,
  page: OcrPageInput,
  signal: AbortSignal,
): Promise<{ text: string; confidence: number | null }> {
  const base = cleanBaseUrl(cfg.baseUrl, 'http://127.0.0.1:8008');
  const form = new FormData();
  const ext = page.mimeType.includes('pdf')
    ? 'pdf'
    : page.mimeType.includes('png')
      ? 'png'
      : page.mimeType.includes('webp')
        ? 'webp'
        : 'jpg';
  form.append(
    'file',
    new Blob([new Uint8Array(page.bytes)], { type: page.mimeType }),
    `page-${page.pageNumber}.${ext}`,
  );
  form.append('lang', cfg.languageHint === 'auto' ? 'auto' : cfg.languageHint);
  if (cfg.model) form.append('model', cfg.model);

  const res = await fetch(`${base}/v1/ocr/extract`, {
    method: 'POST',
    headers: cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : undefined,
    body: form,
    signal,
  }).catch(() => {
    const label = cfg.provider === 'indicocr' ? 'IndicOCR' : cfg.provider;
    throw new OcrUnavailableError(
      `${label} service is not reachable at ${base}. Start it and retry.`,
      'OCR_UNREACHABLE',
    );
  });
  if (!res.ok) {
    throw new OcrUnavailableError(`OCR service (${cfg.provider}) returned HTTP ${res.status}`, 'OCR_HTTP_ERROR');
  }
  const payload = (await res.json()) as {
    text?: string;
    markdown?: string;
    json_text?: string;
    confidence?: number | null;
    data?: { text?: string; markdown?: string; confidence?: number | null };
  };
  const inner = payload.data ?? payload;
  const text = (inner.text ?? inner.markdown ?? payload.json_text ?? '').trim();
  const confidence =
    typeof inner.confidence === 'number' && Number.isFinite(inner.confidence)
      ? Math.max(0, Math.min(1, inner.confidence))
      : null;
  return { text, confidence };
}

async function extractWithOllamaVision(
  cfg: OcrConfig,
  page: OcrPageInput,
  signal: AbortSignal,
): Promise<{ text: string; confidence: number | null }> {
  if (page.mimeType === 'application/pdf') {
    throw new OcrUnavailableError(
      'Ollama vision OCR expects image scans (JPG/PNG/WebP).',
      'OCR_UNSUPPORTED_MIME',
    );
  }
  const base = cleanBaseUrl(cfg.baseUrl, 'http://127.0.0.1:11434');
  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      model: cfg.model,
      stream: false,
      think: false,
      options: { temperature: 0, num_predict: 1200 },
      messages: [
        {
          role: 'user',
          content: `${OCR_SYSTEM_PROMPT}${cfg.languageHint !== 'auto' ? ` Primary script hint: ${cfg.languageHint}.` : ''}`,
          images: [page.bytes.toString('base64')],
        },
      ],
    }),
  });
  if (!res.ok) {
    throw new OcrUnavailableError(`Ollama vision OCR returned HTTP ${res.status}`, 'OCR_HTTP_ERROR');
  }
  const payload = (await res.json()) as { message?: { content?: string } };
  return { text: (payload.message?.content ?? '').trim(), confidence: null };
}

async function extractWithOpenAiVision(
  cfg: OcrConfig,
  page: OcrPageInput,
  signal: AbortSignal,
): Promise<{ text: string; confidence: number | null }> {
  if (page.mimeType === 'application/pdf') {
    throw new OcrUnavailableError(
      'OpenAI-compatible vision OCR expects image scans (JPG/PNG/WebP).',
      'OCR_UNSUPPORTED_MIME',
    );
  }
  const base = cleanBaseUrl(cfg.baseUrl, 'https://api.openai.com/v1');
  const dataUrl = `data:${page.mimeType};base64,${page.bytes.toString('base64')}`;
  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    signal,
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0,
      max_tokens: 1400,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `${OCR_SYSTEM_PROMPT}${cfg.languageHint !== 'auto' ? ` Primary script hint: ${cfg.languageHint}.` : ''}`,
            },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    throw new OcrUnavailableError(`Vision OCR API returned HTTP ${res.status}`, 'OCR_HTTP_ERROR');
  }
  const payload = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return { text: (payload.choices?.[0]?.message?.content ?? '').trim(), confidence: null };
}

export async function extractTextWithOcr(
  cfg: OcrConfig,
  pages: OcrPageInput[],
  timeoutMs = 120_000,
): Promise<OcrResult> {
  if (cfg.provider === 'disabled') throw new OcrDisabledError();
  if (!pages.length) return { text: '', confidence: null, provider: cfg.provider, model: cfg.model };

  const parts: string[] = [];
  const confidences: number[] = [];
  const sorted = [...pages].sort((a, b) => a.pageNumber - b.pageNumber);

  for (const page of sorted) {
    const signal = AbortSignal.timeout(timeoutMs);
    const out =
      cfg.provider === 'ollama-vision'
        ? await extractWithOllamaVision(cfg, page, signal)
        : cfg.provider === 'openai-compatible-vision'
          ? await extractWithOpenAiVision(cfg, page, signal)
          : await extractWithHttpService(cfg, page, signal);
    if (out.text) {
      parts.push(sorted.length > 1 ? `[Page ${page.pageNumber}]\n${out.text}` : out.text);
    }
    if (typeof out.confidence === 'number') confidences.push(out.confidence);
  }

  const avgConfidence = confidences.length
    ? Math.round((confidences.reduce((sum, n) => sum + n, 0) / confidences.length) * 1000) / 1000
    : null;

  return {
    text: parts.join('\n\n').trim(),
    confidence: avgConfidence,
    provider: cfg.provider,
    model: cfg.model,
  };
}
