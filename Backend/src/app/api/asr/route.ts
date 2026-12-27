import { NextResponse } from 'next/server';
import { getAsrHealth, transcribeAudioBuffer } from '@/lib/asr/engine';
import { failed, language as recordLanguage, observe, suppressTrace, withTrace } from '@/lib/telemetry/tracing';
import { PRIVACY_SERVICE_UNAVAILABLE_ERROR, screenIntake } from '@/lib/intakeSafety';
import { excluded } from '@/lib/telemetry/privacy';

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
    const privateAudio = await excluded(request, formData);
    return await withTrace('civic-intake-asr', request, formData, () => transcribe(formData, privateAudio), start);
  } catch (error) {
    return asrError(error);
  }
}

async function transcribe(formData: FormData, privateAudio: boolean) {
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

    const langField = formData.get('lang') ?? process.env.ASR_DEFAULT_LANG ?? 'auto';
    const language = typeof langField === 'string' ? langField.trim().toLowerCase() : '';
    if (!/^(auto|mr|hi|en)$/.test(language)) {
      failed('validation');
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Use lang=auto, en, hi or mr.' } },
        { status: 400 },
      );
    }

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

    const { rawText: _raw, text, ...metadata } = result;
    const screened = await screenIntake([text], privateAudio);
    if (screened.protectedFiling || screened.unavailable) suppressTrace();
    if (screened.unavailable) {
      return observe('response-serialization', () => NextResponse.json(
        {
          error: PRIVACY_SERVICE_UNAVAILABLE_ERROR,
        },
        { status: 503, headers: { 'Retry-After': '5', 'Cache-Control': 'no-store' } },
      ));
    }
    return observe('response-serialization', () => NextResponse.json({ data: {
      ...metadata, text: screened.maskedText, reasonCodes: screened.reasonCodes,
      safetyFlagged: screened.safetyFlagged, requiresHumanReview: screened.requiresHumanReview,
      protectedFiling: screened.protectedFiling, manualOnly: screened.manualOnly,
      guardVerdict: screened.guardVerdict,
    } }));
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
        message: isClientError ? 'Please check the audio recording.' : 'Transcription unavailable.',
      },
    },
    { status: isClientError ? 400 : 500 },
  );
}
