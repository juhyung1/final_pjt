import { fileURLToPath, URL } from 'node:url'
import process from 'node:process'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import vueDevTools from 'vite-plugin-vue-devtools'

// https://vite.dev/config/
// 백엔드를 다른 포트로 띄웠으면 VITE_API_PROXY(예: http://localhost:8200)를 frontend/.env.local 이나 셸에 둔다.
export default defineConfig(({ mode }) => ({
  plugins: [vue(), tailwindcss(), vueDevTools()],
  server: {
    proxy: {
      '/api':
        process.env.VITE_API_PROXY ||
        loadEnv(mode, process.cwd(), '').VITE_API_PROXY ||
        'http://localhost:8080',
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
}))
