import { expect, type Page } from '@playwright/test'

/** mock 운영자 계정으로 로그인한다. mock 에만 있는 계정이라 운영 서버와 관계없다. */
export async function login(page: Page) {
  await page.goto('/login')
  await page.locator('input').first().fill('admin')
  await page.locator('input[type=password]').fill('Test1234!')
  await page.keyboard.press('Enter')
  await expect(page).not.toHaveURL(/\/login/)
}

/**
 * mock 일반 회원으로 로그인하고 redirect 화면까지 기다린다. mock 서버는 비밀번호가 'wrong' 만 아니면 받는다(src/api/mock/adapter.js).
 * 여기 값은 mock 전용 테스트 값이다.
 */
export async function loginAs(page: Page, redirect: string) {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
  await page.getByLabel('이메일 또는 아이디').fill('e2e-user')
  // 라벨이 "비밀번호 *"이고 눈 버튼 이름도 "비밀번호 보기"라 입력칸은 autocomplete 로 집는다
  const password = page.locator('input[autocomplete="current-password"]')
  await password.fill('e2e-mock-pass')
  await password.press('Enter')
  await expect(page).toHaveURL((url) => url.pathname + url.search === redirect)
}

/** 회원가입 1단계에서 이메일을 인증해 2단계로 넘어간다. mock 의 인증 번호는 123456 이다. */
export async function verifySignupEmail(page: Page, email: string) {
  await page.getByRole('textbox', { name: '이메일', exact: true }).fill(email)
  await page.getByRole('button', { name: '인증 번호 받기' }).click()
  await page.getByLabel('인증 번호').fill('123456')
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await expect(page.getByRole('heading', { name: '2단계 · 계정 정보' })).toBeFocused()
}

export const tourDialog = (page: Page) =>
  page.locator('[role=dialog][aria-labelledby=coach-tour-title]')
export const helpButton = (page: Page) => page.locator('button[aria-label="이 화면 도움말 보기"]')

/** 화면을 연다. 도움말이 저절로 열리는 곳은 홈뿐이라(useCoachTour) 홈에서만 기다렸다가 닫는다. */
export async function openScreen(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  if (new URL(page.url()).pathname === '/') {
    const skip = tourDialog(page).getByRole('button', { name: '건너뛰기' })
    await skip.click({ timeout: 1500 }).catch(() => {})
  }
  await expect(tourDialog(page)).toHaveCount(0)
}

export async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}
