import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 진행 기록(12/23): 잔디·월별 막대의 말풍선과 나타나는 움직임, 밑줄 탭.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-23T10:00:00+09:00'))
})

test('잔디 칸과 월별 막대에 마우스를 올리거나 초점이 가면 정보가 뜬다', async ({
  page,
  isMobile,
}) => {
  await loginAs(page, '/analysis/progress')
  const cell = page.getByRole('button', { name: '11월 28일 1건' })
  const month = page.getByRole('img', { name: '2026년 11월 4건' })
  const tip = page.getByRole('tooltip')
  await expect(cell).toBeVisible()
  if (!isMobile) {
    await cell.hover()
    await expect(tip).toHaveText(/11월 28일 · 1건\s*경험 기록 목록 조회 API 설계/)
    await month.hover()
    await expect(tip).toHaveText(/2026년 11월\s*4건/)
    await page.mouse.move(0, 0)
    await expect(tip).toHaveCount(0)
  }
  // Tab 으로 들어온 초점(마우스로 누른 초점에는 뜨지 않는다)
  await page.getByRole('button', { name: '11월 25일 1건' }).focus()
  await page.keyboard.press('Tab')
  await expect(cell).toBeFocused()
  await expect(tip).toHaveText(/11월 28일 · 1건/)
  const box = (await tip.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width)
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})

test('칸과 막대는 차례로 나타나고, 움직임 줄이기면 바로 보인다', async ({ page }) => {
  await loginAs(page, '/analysis/progress')
  const cell = page.getByRole('button', { name: '11월 28일 1건' })
  const bar = page.getByRole('img', { name: '2026년 11월 4건' }).locator('span').last()
  await expect(cell).toHaveCSS('animation-name', 'cell-in')
  await expect(bar).toHaveCSS('animation-name', 'bar-rise')
  await expect(cell).not.toHaveCSS('animation-delay', '0s')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(cell).toHaveCSS('animation-name', 'none')
  await expect(bar).toHaveCSS('animation-name', 'none')
})

test('고른 날 기록 줄은 종류와 역량 칩을 보인다', async ({ page }) => {
  await loginAs(page, '/analysis/progress')
  const tabs = page.getByRole('group', { name: '진행 데이터 선택' })
  await expect(tabs.getByRole('button', { name: '활동 기록' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  const day = page.locator('main li').filter({ hasText: '경험 기록 목록 조회 API 설계' })
  await expect(day.getByText('프로젝트', { exact: true })).toBeVisible()
  await expect(day.getByRole('list', { name: '역량 태그' }).getByRole('listitem')).toHaveCount(2)
  await tabs.getByRole('button', { name: '또 하고 싶었던 일' }).click()
  await expect(page).toHaveURL(/tab=preference/)
  await expect(page.getByText('체크아웃에서 고른 "다시 하고 싶은 정도" 기준')).toBeVisible()
})

test('또 하고 싶었던 일은 점수가 높은 경험부터이고 제목을 누르면 상세로 간다', async ({ page }) => {
  await loginAs(page, '/analysis/progress?tab=preference')
  // mock: 5번 경험은 체크아웃 6건 평균 4.2, 3번은 3점, 나머지는 점수가 없다
  const items = page.locator('main ol > li')
  await expect(items).toHaveCount(2)
  await expect(items.first()).toContainText('경험 기록 목록 조회 API 설계')
  await expect(items.first()).toContainText(/4\.2\s*\/ 5점/)
  await expect(items.last()).toContainText(/3\s*\/ 5점/)
  await expectNoHorizontalOverflow(page)
  await items.first().getByRole('link').click()
  await expect(page).toHaveURL(/\/experiences\/5$/)
})
