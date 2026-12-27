import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

// `npm run dev` forwards the API paths to a real appliance, so the UI and the
// APIs share an origin like they do once deployed. Keep in sync with the
// ingress in huemie-gitops-base (appliance/base/default/ingress.yaml).
const appliancePaths = [
  '/authentication-service',
  '/device-store',
  '/ittt-orchestrator',
  '/adapter-attendant',
  '/chatbot-service',
  '/cloud-connect-client',
]

function applianceProxy(mode) {
  // From the environment or .env.local (not in git), see the README.
  const { APPLIANCE_URL } = loadEnv(mode, process.cwd(), 'APPLIANCE_')
  if (!APPLIANCE_URL) {
    throw new Error('Set APPLIANCE_URL to your appliance, e.g. APPLIANCE_URL=https://192.168.1.10 in .env.local')
  }
  return Object.fromEntries(appliancePaths.map(path => [path, {
    target: APPLIANCE_URL,
    changeOrigin: true,
    // Appliances have a self-signed certificate.
    secure: false,
  }]))
}

// https://vite.dev/config/
export default defineConfig(({ command, mode, isPreview }) => ({
  plugins: [
    vue(),
    vueDevTools(),
  ],
  server: {
    port: 5173,
    strictPort: true,
    proxy: command === 'serve' && !isPreview ? applianceProxy(mode) : undefined,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    },
  },
}))
