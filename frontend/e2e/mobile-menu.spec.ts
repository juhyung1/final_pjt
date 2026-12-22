import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 모바일 전체 메뉴는 화면보다 길 수 있다. 메뉴 안을 끝까지 내리면 맨 아래 버튼이 화면 안에 다 들어오고 눌려야 한다.
async function expectLastButtonReachable(page: Page, role: 'link' | 'button', name: string) {
  await page.getByRole('button', { name: '메뉴', exact: true }).click()
  const menu = page.locator('#gnb')
  await expect(menu).toBeVisible()
  const last = menu.getByRole(role, { name, exact: true })
  await menu.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await expect(last).toBeInViewport({ ratio: 1 })
  // 하단 탭바 같은 다른 요소에 가려지지 않고 실제로 눌리는지까지 본다(누르지는 않는다)
  await last.click({ trial: true })
}

test.beforeEach(({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 1100, '모바일 전체 메뉴는 1100px 미만에만 있다')
})

test('비회원: 메뉴를 끝까지 내리면 회원가입 버튼이 화면 안에 있다', async ({ page }) => {
  await page.goto('/terms') // 로그인 전용이라 비회원은 공개 화면(약관)에서 메뉴를 본다
  await expectLastButtonReachable(page, 'link', '회원가입')
})

test('회원: 메뉴를 끝까지 내리면 로그아웃 버튼이 화면 안에 있다', async ({ page }) => {
  await loginAs(page, '/postings')
  await expectLastButtonReachable(page, 'button', '로그아웃')
})

test('회원: 직무 목록 메뉴는 없고, 직무 비교를 누르면 선택된 것으로 보인다', async ({ page }) => {
  await loginAs(page, '/analysis')
  const open = () => page.getByRole('button', { name: '메뉴', exact: true }).click()
  const menu = page.locator('#gnb')
  // 세부 메뉴는 분류를 펼쳐야 보인다
  const expand = () => menu.getByRole('button', { name: '직무 분석', exact: true }).click()
  await open()
  await expand()
  await menu.getByRole('link', { name: '직무 비교' }).click()
  await expect(page).toHaveURL(/\/jobs$/)
  await open()
  await expand()
  await expect(menu.getByRole('link', { name: '직무 비교' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(menu.getByRole('link', { name: '직무 목록' })).toHaveCount(0)
  await expect(menu.locator('a[aria-current="page"]')).toHaveText(['직무 비교'])
})
