import { expect, type Page } from '@playwright/test'

/** 화면 안 메뉴로 지원 관리에 간다(mock 데이터는 새로고침하면 사라진다). 넓으면 왼쪽 사이드바, 좁으면 전체 메뉴를 쓴다. */
export async function openSchedules(page: Page) {
  const sidebar = page.getByRole('navigation', { name: '채용 공고 메뉴' })
  if ((page.viewportSize()?.width ?? 0) >= 1100) {
    await sidebar.getByRole('link', { name: '지원 관리' }).click()
  } else {
    await page.getByRole('button', { name: '메뉴', exact: true }).click()
    const menu = page.locator('#gnb')
    await menu.getByRole('button', { name: '채용 공고', exact: true }).click()
    await menu.getByRole('link', { name: '지원 관리', exact: true }).click()
  }
  await expect(page).toHaveURL(/\/schedules$/)
}
