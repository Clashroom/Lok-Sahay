import { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import type { BaseMessage } from '@langchain/core/messages';
import type { Runnable } from '@langchain/core/runnables';
import type { Span } from '@opentelemetry/api';
import { label } from './config';
import { current } from './provider';
import { category, failed, finish, startChildObservation } from './tracing';

function count(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function usage(span: Span, message: BaseMessage & {
  usage_metadata?: { input_tokens: number; output_tokens: number; total_tokens: number };
}) {
  const meta = (message.response_metadata ?? {}) as Record<string, unknown>;
  const tokens = message.usage_metadata;
  const prompt = count(meta.prompt_eval_count) ?? count(tokens?.input_tokens);
  const output = count(meta.eval_count) ?? count(tokens?.output_tokens);
  const total = prompt !== undefined && output !== undefined ? prompt + output : count(tokens?.total_tokens);
  if (prompt !== undefined) span.setAttribute('llm.token_count.prompt', prompt);
  if (output !== undefined) span.setAttribute('llm.token_count.completion', output);
  if (total !== undefined) span.setAttribute('llm.token_count.total', total);
  for (const key of ['load_duration', 'prompt_eval_duration', 'eval_duration', 'total_duration']) {
    const ns = count(meta[key]);
    if (ns !== undefined) span.setAttribute('ollama.' + key + '_ms', ns / 1e6);
  }
  const ns = count(meta.eval_duration);
  if (ns && output !== undefined) span.setAttribute('ollama.tokens_per_second', output * 1e9 / ns);
}

type Operation = 'scope-classification' | 'location-extraction' | 'taluka-resolution' | 'locality-resolution'
  | 'locality-match-validation' | 'description-generation' | 'policy-field-extraction'
  | 'conversational-reply' | 'grounded-selection' | 'case-evidence-summary';

export async function structured<T>(name: Operation, runnable: Runnable<BaseMessage[], T>,
  messages: BaseMessage[], options: { signal: AbortSignal }, parent?: Span) {
  const chain = startChildObservation(name, parent);
  if (!chain) return runnable.invoke(messages, options);
  let generation: Span | undefined;
  let ended: number | undefined;
  let failure: ReturnType<typeof category> | undefined;
  // One handler per structured invocation; metadata disappears after Zod parsing.
  const handler = BaseCallbackHandler.fromMethods({
    handleChatModelStart(_model, _messages, _id, _parent, _extra, _tags, metadata) {
      generation = startChildObservation('qwen-generation', chain);
      if (!generation) return;
      current()!.calls++;
      generation.setAttributes({
        'llm.provider': 'ollama',
        'llm.model_name': label(process.env.CHAT_MODEL ?? 'qwen3.5:2b', 'custom'),
        'llm.invocation_parameters': JSON.stringify({
          temperature: count(metadata?.ls_temperature),
          num_predict: count(metadata?.ls_max_tokens),
        }),
        'llm.retry_count': 0, // Both clients have maxRetries: 0.
      });
    },
    handleLLMEnd(result) {
      ended = performance.timeOrigin + performance.now();
      const message = result.generations[0]?.[0];
      if (generation && message && 'message' in message) {
        try { usage(generation, message.message as BaseMessage); } catch { /* Missing metadata. */ }
      }
    },
    handleLLMError(error) {
      failure = category(options.signal.reason ?? error);
    },
  });
  handler.awaitHandlers = true;
  try {
    return await runnable.invoke(messages, { ...options, callbacks: [handler] });
  } catch (error) {
    failure ??= ended && !options.signal.aborted ? 'structured-output' : category(options.signal.reason ?? error);
    failed(failure);
    throw error;
  } finally {
    try {
      generation?.setAttribute('structured_output.success', !failure);
      chain.setAttribute('structured_output.success', !failure);
    } catch { /* Discard instrumentation errors. */ }
    finish(generation, failure, ended);
    finish(chain, failure);
  }
}
