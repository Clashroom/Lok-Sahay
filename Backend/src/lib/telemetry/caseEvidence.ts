import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { ChatOllama } from '@langchain/ollama';
import { z } from 'zod';
import { structured } from './langchain';
import { current } from './provider';

type CaseEvidence =
  | { kind: 'duplicate'; proposal: { reportCount: number; score: number; reasonCodes: string[] } | null }
  | { kind: 'memory'; matchCount: number; verifiedFixCount: number; topScore: number | null };

// The model explains aggregate evidence only. It never sees a complaint or decides a case outcome.
export async function summarizeCaseEvidence(evidence: CaseEvidence, requestSignal: AbortSignal) {
  const state = current();
  if (!state || state.excluded || requestSignal.aborted) return;

  try {
    const model = new ChatOllama({
      model: process.env.CHAT_MODEL ?? 'qwen3.5:2b',
      baseUrl: process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434',
      temperature: 0,
      numPredict: 96,
      keepAlive: '10m',
      think: false,
      maxRetries: 0,
    });
    const writer = model.withStructuredOutput(z.object({ explanation: z.string().trim().min(1).max(280) }));
    const { explanation } = await structured('case-evidence-summary', writer, [
      new SystemMessage(
        'Explain the supplied grievance matching result in one plain-language sentence. ' +
        'Use only the data given. A duplicate proposal is pending human review, not a confirmed link. ' +
        'Similar cases and past fixes do not prove the current issue is the same or resolved.',
      ),
      new HumanMessage(JSON.stringify(evidence)),
    ], { signal: AbortSignal.any([requestSignal, AbortSignal.timeout(5_000)]) });
    state.root.setAttribute('agent.evidence_summary', explanation);
  } catch {
    // An advisory summary must not alter or fail the underlying operation.
  }
}
