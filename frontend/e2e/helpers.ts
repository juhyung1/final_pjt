import { expect, type Page } from '@playwright/test'

/**
 * mock 모드 로그인. mock 서버는 비밀번호가 'wrong' 만 아니면 받는다(src/api/mock/adapter.js).
 * 여기 값은 mock 전용 테스트 값이다. 로그인 뒤 redirect 화면까지 기다린다.
 */
export async function loginAs(page: Page, redirect: string) {
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`)
  await page.getByLabel('아이디').fill('e2e-user')
  // 라벨이 "비밀번호 *"이고 눈 버튼 이름도 "비밀번호 보기"라 입력칸은 autocomplete 로 집는다
  const password = page.locator('input[autocomplete="current-password"]')
  await password.fill('e2e-mock-pass')
  await password.press('Enter')
  await expect(page).toHaveURL(new RegExp(`${redirect.replace(/[?]/g, '\\?')}$`))
}
