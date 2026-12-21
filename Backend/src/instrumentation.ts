export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { initLangfuseTelemetry } = await import('./lib/telemetry/init');
    initLangfuseTelemetry();
  }
}
