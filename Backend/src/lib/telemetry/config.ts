export function label(value: string | undefined, fallback: string) {
  return value && /^[a-zA-Z0-9_.:/-]{1,96}$/.test(value) ? value : fallback;
}

export function settings() {
  const env = process.env;
  const provider = env.OBSERVABILITY_PROVIDER ?? 'phoenix';
  if (env.OBSERVABILITY_ENABLED !== 'true' || provider === 'disabled') return;
  if (provider !== 'phoenix' && provider !== 'console') throw Error();
  const endpoint = env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT ?? 'http://127.0.0.1:6006/v1/traces';
  const protocol = env.OTEL_EXPORTER_OTLP_TRACES_PROTOCOL ?? 'http/protobuf';
  const rate = Number(env.OBSERVABILITY_SAMPLE_RATE ?? 1);
  if (!(rate >= 0 && rate <= 1)) throw Error();
  if (provider === 'phoenix' && (protocol !== 'http/protobuf' ||
    !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/v1\/traces$/.test(endpoint))) throw Error();
  return {
    provider, rate, endpoint: provider === 'phoenix' ? new URL(endpoint) : undefined,
    project: label(env.OBSERVABILITY_PROJECT, 'lok-sahay'),
    service: label(env.OTEL_SERVICE_NAME, 'lok-sahay-nextjs'),
  };
}

export function debug(message: string) {
  if (process.env.OBSERVABILITY_DEBUG === 'true') console.warn('[observability]', message);
}
