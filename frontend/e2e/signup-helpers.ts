import { expect, type Page } from '@playwright/test'

/** 회원가입 1단계에서 이메일을 인증해 2단계로 넘어간다. mock 의 인증 번호는 123456 이다. */
export async function verifySignupEmail(page: Page, email: string) {
  await page.getByRole('textbox', { name: '이메일', exact: true }).fill(email)
  await page.getByRole('button', { name: '인증 번호 받기' }).click()
  await page.getByLabel('인증 번호').fill('123456')
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await expect(page.getByRole('heading', { name: '2단계 · 계정 정보' })).toBeFocused()
}

/** 2단계(비밀번호·닉네임)를 채우고 약관 단계로 넘어간다. */
export async function fillAccountStep(page: Page, nickname: string) {
  const password = page.locator('input[autocomplete="new-password"]')
  await password.first().fill('Password123!')
  await password.nth(1).fill('Password123!')
  await page.getByLabel('닉네임').fill(nickname)
  await page.getByRole('button', { name: '다음', exact: true }).click()
  await expect(page.getByRole('heading', { name: '3단계 · 약관 동의' })).toBeFocused()
}
