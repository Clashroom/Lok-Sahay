export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Never enable implicit LangSmith or verbose prompt handlers, even in disabled mode.
    for (const key of ['LANGCHAIN_VERBOSE', 'LANGCHAIN_TRACING', 'LANGCHAIN_TRACING_V2',
      'LANGSMITH_TRACING', 'LANGSMITH_TRACING_V2']) process.env[key] = 'false';
    const { initialize } = await import('./lib/telemetry/provider');
    initialize();
    const { startNotificationWorker } = await import('./lib/notificationWorker');
    startNotificationWorker();
    if (process.env.NEXT_PHASE !== 'phase-production-build' && process.env.DATABASE_URL) {
      const { startPostalWorker } = await import('./lib/postalWorker');
      startPostalWorker();
    }
    if (process.env.NODE_ENV === 'development') {
      const { startWhatsAppWorker } = await import('./lib/whatsappWorker');
      startWhatsAppWorker();
    }
    if (process.env.NODE_ENV === 'development' && process.env.WHATSAPP_PROVIDER === 'baileys') {
      const { startBaileys } = await import('./lib/baileysSender');
      const { pairChat, sendWhatsAppPairingConfirmation } = await import('./lib/whatsapp');
      void startBaileys(pairChat, sendWhatsAppPairingConfirmation)
        .catch(() => console.warn('[WhatsApp] Sender unavailable. Check local session storage.'));
    }
    if (process.env.NEXT_PHASE !== 'phase-production-build' && process.env.DATABASE_URL) {
      void import('./lib/presidio').then(m => m.checkPresidioHealth?.()).catch(() => {});
    }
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
