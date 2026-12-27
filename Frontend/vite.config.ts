import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const appMode = (env.VITE_APP_MODE ?? 'local').trim().toLowerCase()
  const enableProxy = appMode === 'local' || appMode === 'connected'
  const proxyTarget = (env.VITE_API_PROXY_TARGET ?? 'http://127.0.0.1:3001').trim()
  const apiProxy: Record<string, ProxyOptions> = {
    '/api': {
      // Match the backend launcher's IPv4 binding even when localhost prefers ::1.
      target: proxyTarget,
      configure: (proxy) => {
        proxy.on('proxyReq', (proxyRequest, request) => {
          if (request.headers.host) {
            proxyRequest.setHeader('x-forwarded-host', request.headers.host);
          }
        });
      },
    },
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    preview: {
      proxy: appMode === 'connected' ? apiProxy : {},
    },
    server: {
      proxy: enableProxy ? apiProxy : undefined,
    },
  }
})
