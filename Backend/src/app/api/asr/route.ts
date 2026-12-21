import { NextResponse } from 'next/server';
import { getAsrHealth, transcribeAudioBuffer } from '@/lib/asr/engine';
import {
  extractSessionIdFromRequest,
  resolveAuthenticatedUserId,
  safeTelemetryErrorCode,
  withTrace,
} from '@/lib/telemetry/tracing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const status = await getAsrHealth();
  return NextResponse.json(status, { status: status.ok ? 200 : 503 });
}

export async function POST(request: Request) {
  const formData = await request.formData().catch(() => null);
  const sessionField = formData?.get('sessionId');
  const sessionId = extractSessionIdFromRequest(
    request,
    typeof sessionField === 'string' ? sessionField : undefined,
  );
  const protectedField = formData?.get('protectedFiling');
  const sensitiveField = formData?.get('sensitive');
  const excludeTelemetry =
    protectedField === 'true' || sensitiveField === 'true';
  const userId = excludeTelemetry ? undefined : await resolveAuthenticatedUserId(request);

  return withTrace(
    {
      name: 'indic-transcribe-asr',
      sessionId,
      userId,
      tags: ['asr', 'intake'],
      exclude: excludeTelemetry,
      metadata: {
        route: '/api/asr',
        hasSessionId: Boolean(sessionId),
      },
    },
    async (trace) => {
      try {
        if (!formData) {
          trace.update({
            level: 'WARNING',
            statusMessage: 'invalid_form_data',
            metadata: { status: 'validation_error' },
          });
          return NextResponse.json(
            { error: { code: 'VALIDATION_ERROR', message: 'Upload a non-empty audio file or recording.' } },
            { status: 400 },
          );
        }

        const audio = formData.get('audio');
        if (!(audio instanceof Blob) || audio.size === 0) {
          trace.update({
            level: 'WARNING',
            statusMessage: 'empty_audio',
            metadata: { status: 'validation_error' },
          });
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

        trace.update({
          statusMessage: result.isSilent ? 'silent_or_short' : result.lidUncertain ? 'lid_uncertain' : 'success',
          level: result.lidUncertain ? 'WARNING' : 'DEFAULT',
          metadata: {
            selectedLanguage: result.selectedLanguage,
            language: result.language,
            detectedLanguage: result.detectedLanguage,
            autoDetected: result.autoDetected,
            confidence: result.confidence,
            lidMargin: result.lidMargin,
            lidUncertain: result.lidUncertain,
            executionProvider: result.executionProvider,
            decoderUsed: result.decoderUsed,
            chunks: result.chunks,
            durationSec: result.durationSec,
            latencyMs: result.latencyMs,
            isSilent: Boolean(result.isSilent),
            textLength: result.text.length,
          },
        });

        return NextResponse.json({ data: result });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Indic-Transcribe speech-to-text failed.';
        const isClientError =
          /empty|exceeds|unsupported|corrupted|decode audio/i.test(message);
        const errorCode = safeTelemetryErrorCode(error);

        trace.update({
          level: isClientError ? 'WARNING' : 'ERROR',
          statusMessage: errorCode,
          metadata: {
            errorCode,
            isClientError,
          },
        });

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
    },
  );
}
