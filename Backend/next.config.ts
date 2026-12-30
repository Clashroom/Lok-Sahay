import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['onnxruntime-node', 'ffmpeg-static', 'baileys', 'qrcode-terminal'],
};

export default nextConfig;
