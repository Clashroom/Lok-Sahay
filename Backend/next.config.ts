import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: [
    'onnxruntime-node',
    'ffmpeg-static',
    '@opentelemetry/sdk-node',
    '@langfuse/otel',
    '@langfuse/tracing',
  ],
};

export default nextConfig;
