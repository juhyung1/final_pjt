import os from 'node:os'
import process from 'node:process'
import { defineConfig, devices } from '@playwright/test'

// 화면 자동 테스트. mock 데이터로 개발 서버를 띄워 실제 브라우저에서 확인한다(백엔드·DB·AI 호출 없음).
// 5173(평소 개발 서버)과 겹치지 않게 다른 포트를 쓴다.
const PORT = 5214
const isCI = Boolean(process.env.CI)
// PW_CHANNEL=chrome 이면 Playwright 가 받은 Chromium 대신 PC 에 깔린 Chrome 으로 돌린다(브라우저를 따로 받지 않을 때). 비워 두면 기본 그대로다.
const channel = process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}

// 동시에 띄우는 브라우저 수. PC 는 스레드의 절반까지, 많아도 6개다. 성능이 낮으면 --workers=2 처럼 줄인다. CI 는 3개로 고정한다.
const workers = isCI ? 3 : Math.min(6, Math.max(1, Math.floor(os.availableParallelism() / 2)))

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: true,
  workers,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  timeout: 60_000,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    ...channel,
  },
  projects: [
    { name: 'mobile-360', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } } },
    { name: 'mobile-390', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // 첫 화면 로딩의 최소 2초는 테스트마다 기다리지 않는다(데이터를 기다리는 동작은 그대로다).
    env: { VITE_USE_MOCK: 'true', VITE_BOOT_MIN_MS: '0' },
    // 이미 떠 있는 서버는 mock 이 아닐 수 있어 다시 쓰지 않는다.
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
