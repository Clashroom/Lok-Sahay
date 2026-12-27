import { API_BASE_URL, ENABLE_BACKEND_API } from '../config/siteConfig';
import type { Language } from '../context/AppContext';

export type SpeechLanguage = Language | 'auto';

export interface Transcript {
  text: string;
  language: Language;
  model: string;
  autoDetected: boolean;
  confidence: number | null;
  lidUncertain: boolean;
  lidCandidates: Array<{ lang: string; probability: number }>;
  executionProvider: string;
  latencyMs: number;
  protectedFiling: boolean;
  requiresHumanReview: boolean;
  isSilent?: boolean;
  reasonCodes?: string[];
}

export async function transcribeRecording(
  audio: Blob,
  language: SpeechLanguage,
  options: { privateAudio: boolean; session?: string | null; signal?: AbortSignal },
): Promise<Transcript> {
  if (!ENABLE_BACKEND_API) throw new Error('Voice transcription requires the local backend.');
  const form = new FormData();
  form.append('audio', audio, 'recording');
  form.append('lang', language);
  form.append('excludeTelemetry', String(options.privateAudio));
  const response = await fetch(`${API_BASE_URL}/asr`, {
    method: 'POST',
    headers: options.session ? { 'X-Session-Id': options.session } : undefined,
    signal: options.signal,
    body: form,
  });
  const payload: { data?: Transcript; error?: { message?: string } } | null =
    await response.json().catch(() => null);
  if (!response.ok || !payload?.data) {
    throw new Error(payload?.error?.message ?? 'Speech transcription failed.');
  }
  const data = payload.data;
  if (data.reasonCodes?.includes('PII_SCREEN_UNAVAILABLE')) {
    throw new Error('Privacy screening unavailable. Please try again or type your message.');
  }
  if (!data.text?.trim()) {
    throw new Error(data.isSilent
      ? 'The recording was silent or too short. Please try again.'
      : 'No clear speech detected. Select your spoken language and try again.');
  }
  return data;
}
