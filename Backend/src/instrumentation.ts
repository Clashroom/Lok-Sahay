export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Never enable implicit LangSmith or verbose prompt handlers, even in disabled mode.
    for (const key of ['LANGCHAIN_VERBOSE', 'LANGCHAIN_TRACING', 'LANGCHAIN_TRACING_V2',
      'LANGSMITH_TRACING', 'LANGSMITH_TRACING_V2']) process.env[key] = 'false';
    const { initialize } = await import('./lib/telemetry/provider');
    initialize();
    const { startNotificationWorker } = await import('./lib/notificationWorker');
    startNotificationWorker();
    if (process.env.NEXT_PHASE !== 'phase-production-build' && process.env.ASR_PRELOAD !== 'false') {
      try {
        const { getIndicTranscribeEngine } = await import('./lib/asr/engine');
        const engine = await getIndicTranscribeEngine();
        console.info(`[ASR] Indic-Transcribe ready: ${engine.executionProvider} (${engine.tokenizer.supportedLanguages.join(', ')})`);
      } catch (error) {
        // Keep text intake available on machines without the offline model.
        console.warn('[ASR] Preload failed; will retry on voice input.', error);
      }
    }
  }
}
