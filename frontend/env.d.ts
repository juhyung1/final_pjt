/// <reference types="vite/client" />

// 환경 변수 타입. .env.example 의 항목과 맞춘다. import.meta.env.VITE_* 는 문자열이다.
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_USE_MOCK?: string
  readonly VITE_BOOT_MIN_MS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
