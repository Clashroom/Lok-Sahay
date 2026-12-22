import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['onnxruntime-node', 'ffmpeg-static'],
};

export default nextConfig;
