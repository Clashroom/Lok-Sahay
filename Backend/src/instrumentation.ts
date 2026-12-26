export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Never enable implicit LangSmith or verbose prompt handlers, even in disabled mode.
    for (const key of ['LANGCHAIN_VERBOSE', 'LANGCHAIN_TRACING', 'LANGCHAIN_TRACING_V2',
      'LANGSMITH_TRACING', 'LANGSMITH_TRACING_V2']) process.env[key] = 'false';
    const { initialize } = await import('./lib/telemetry/provider');
    initialize();
    const { startNotificationWorker } = await import('./lib/notificationWorker');
    startNotificationWorker();
  }
}
