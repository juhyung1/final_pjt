import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// 로컬 개발: 브라우저는 5173만 보고, /api 는 Spring(8080)으로 프록시 → 쿠키·CSRF가 같은 출처로 동작
export default defineConfig({
  plugins: [vue()],
  // .env 는 레포 루트 하나만 쓴다 (VITE_KAKAO_MAP_JS_KEY 등). VITE_ 접두어만 브라우저에 노출됨
  envDir: '..',
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    proxy: {
      // API_PROXY_TARGET 으로 바꿀 수 있다 (예: 다른 포트에 띄운 백엔드 확인용)
      '/api': { target: process.env.API_PROXY_TARGET ?? 'http://localhost:8080', changeOrigin: false },
    },
  },
})
