import { defineConfig } from '@playwright/test'

// 화면 테스트(e2e/). 백엔드 없이 mock 모드(VITE_USE_MOCK=true, src/api/mock)로 개발 서버를 띄워 화면 동작만 본다.
// 브라우저는 따로 받지 않고 PC 에 깔린 Chrome 을 쓴다(channel: 'chrome'). 실행: npm run test:e2e
// mock 데이터는 페이지를 새로 열 때마다 처음 상태로 돌아가므로 테스트끼리 서로 영향을 주지 않는다.
const PORT = 5180

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    locale: 'ko-KR',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    env: { VITE_USE_MOCK: 'true' },
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
