import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 목록 화면을 내렸을 때(WT-07, 12/22 저녁 요청): 검색 줄은 따라오지 않고, "맨 위로" 버튼은 어느 화면에서나 뜬다.
const scrollTo = (page: Page, top: number) =>
  page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), top)

const SEARCH_ROWS = [
  { path: '/community', label: '게시글 검색' },
  { path: '/postings', label: '공고 검색어' },
  { path: '/postings?tab=live', label: '실시간 공고 키워드' },
  { path: '/jobs', label: '직무 검색' },
]

for (const { path, label } of SEARCH_ROWS) {
  test(`${path} 검색 줄은 따라오지 않고 목록과 함께 올라간다`, async ({ page }) => {
    // 목록이 짧아도 검색 줄이 화면을 벗어날 만큼 내려갈 수 있게 화면을 낮춘다
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 300 })
    await loginAs(page, path)
    const search = page.getByRole('search', { name: label })
    await expect(search).toBeVisible()
    const box = (await search.boundingBox())!
    const passed = box.y + box.height + 20
    // 목록이 그려지면 검색 줄이 있던 자리를 지나칠 만큼 내려간다
    await expect(async () => {
      await scrollTo(page, passed)
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(Math.floor(passed))
    }).toPass()
    await expect(search).not.toBeInViewport()
  })
}

test('경험 기록의 필터도 내리면 목록과 함께 올라간다', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 420 })
  await loginAs(page, '/experiences')
  const filter = page.locator('[data-tour=experience-filter]')
  await expect(filter).toBeVisible()
  await expect(page.locator('main').getByRole('listitem').first()).toBeVisible()
  const before = (await filter.boundingBox())!
  await scrollTo(page, before.y + before.height + 40)
  await expect(filter).not.toBeInViewport()
})

for (const path of ['/experiences', '/analysis', '/analysis/progress', '/postings', '/schedules']) {
  test(`${path} 조금 내리면 "맨 위로" 버튼이 뜨고, 누르면 맨 위로 간다`, async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 420 })
    await loginAs(page, path)
    const button = page.getByRole('button', { name: '맨 위로' })
    await expect(page.locator('main h1').first()).toBeVisible()
    await expect(button).toHaveCount(0)
    // 내용이 늦게 그려지면 다시 내린다
    await expect(async () => {
      await scrollTo(page, 260)
      await expect(button).toBeVisible({ timeout: 500 })
    }).toPass()
    await button.click()
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
    await expect(button).toHaveCount(0)
  })
}
