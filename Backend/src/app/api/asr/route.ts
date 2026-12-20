import { NextResponse } from 'next/server';
import { getAsrHealth, transcribeAudioBuffer } from '@/lib/asr/engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const status = await getAsrHealth();
  return NextResponse.json(status, { status: status.ok ? 200 : 503 });
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const audio = formData.get('audio');

    if (!(audio instanceof Blob) || audio.size === 0) {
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

    const arrayBuffer = await audio.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const result = await transcribeAudioBuffer(buffer, {
      language,
      chunkSeconds,
      maxNewTokens,
    });

    return NextResponse.json({ data: result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Indic-Transcribe speech-to-text failed.';
    const isClientError =
      /empty|exceeds|unsupported|corrupted|decode audio/i.test(message);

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
}
