import { NextResponse } from 'next/server';
import { getAsrHealth, transcribeAudioBuffer } from '@/lib/asr/engine';
import { failed, language as recordLanguage, observe, withTrace } from '@/lib/telemetry/tracing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const status = await getAsrHealth();
  return NextResponse.json(status, { status: status.ok ? 200 : 503 });
}

export async function POST(request: Request) {
  const start = performance.timeOrigin + performance.now();
  try {
    const formData = await request.formData();
    return await withTrace('civic-intake-asr', request, formData, () => transcribe(formData), start);
  } catch (error) {
    return asrError(error);
  }
}

async function transcribe(formData: FormData) {
  try {
    const validation = await observe('request-validation', () => {
      const audio = formData.get('audio');
      return audio instanceof Blob && audio.size > 0
        ? { success: true as const, audio } : { success: false as const };
    });
    if (!validation.success) {
      failed('validation');
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Upload a non-empty audio file or recording.' } },
        { status: 400 },
      );
    }

    const langField = formData.get('lang');
    const language = typeof langField === 'string' && langField.trim() ? langField.trim() : 'auto';

    const chunkField = formData.get('chunkSeconds');
    const chunkSeconds =
      typeof chunkField === 'string' && Number.isFinite(Number(chunkField))
        ? Number(chunkField)
        : undefined;

    const maxTokensField = formData.get('maxNewTokens');
    const maxNewTokens =
      typeof maxTokensField === 'string' && Number.isFinite(Number(maxTokensField))
        ? Number(maxTokensField)
        : undefined;

    const arrayBuffer = await validation.audio.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    recordLanguage(language);
    const result = await observe('speech-transcription', () => transcribeAudioBuffer(buffer, {
      language,
      chunkSeconds,
      maxNewTokens,
    }));

    return observe('response-serialization', () => NextResponse.json({ data: result }));
  } catch (error) {
    return asrError(error);
  }
}

function asrError(error: unknown) {
  const message =
    error instanceof Error ? error.message : 'Indic-Transcribe speech-to-text failed.';
  const isClientError =
    /empty|exceeds|unsupported|corrupted|decode audio/i.test(message);

  failed(isClientError ? 'validation' : 'processing');
  return NextResponse.json(
    {
      error: {
        code: isClientError ? 'VALIDATION_ERROR' : 'ASR_ERROR',
        message,
      },
    },
    { status: isClientError ? 400 : 500 },
  );
}
