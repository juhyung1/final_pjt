import { expect, type Page } from '@playwright/test'

/** mock 운영자 계정으로 로그인한다. mock 에만 있는 계정이라 운영 서버와 관계없다. */
export async function login(page: Page) {
  await page.goto('/login')
  await page.locator('input').first().fill('admin')
  await page.locator('input[type=password]').fill('Test1234!')
  await page.keyboard.press('Enter')
  await expect(page).not.toHaveURL(/\/login/)
}

export const tourDialog = (page: Page) =>
  page.locator('[role=dialog][aria-labelledby=coach-tour-title]')
export const helpButton = (page: Page) => page.locator('button[aria-label="이 화면 도움말 보기"]')

/** 처음 들어간 화면에서 저절로 열리는 도움말을 닫는다. 도움말이 없는 화면이면 그냥 지나간다. */
export async function openScreen(page: Page, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  const skip = tourDialog(page).getByRole('button', { name: '건너뛰기' })
  await skip.click({ timeout: 1500 }).catch(() => {})
  await expect(tourDialog(page)).toHaveCount(0)
}
