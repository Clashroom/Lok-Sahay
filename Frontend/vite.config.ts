import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  preview: { proxy: {} },
  server: {
    proxy: (loadEnv(mode, process.cwd()).VITE_APP_MODE ?? 'local') === 'local' ? {
      '/api': {
        // Match the backend launcher's IPv4 binding even when localhost prefers ::1.
        target: 'http://127.0.0.1:3001',
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyRequest, request) => {
            if (request.headers.host) {
              proxyRequest.setHeader('x-forwarded-host', request.headers.host);
            }
          });
        },
      },
    } : undefined,
  },
}))
