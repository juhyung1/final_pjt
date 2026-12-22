import { expect, test, type Page } from '@playwright/test'

// 진입 화면(/welcome)의 첫 장면: 큰 글씨 두 문장이 저절로 이어지고, 로고를 누르면 처음부터 다시 나온다.
const text = (page: Page, value: string) => page.locator('.hook-text', { hasText: value })
const opacity = (page: Page, value: string) =>
  text(page, value).evaluate((el) => Number(getComputedStyle(el).opacity))
const heroOpacity = (page: Page) =>
  page
    .locator('#welcome-title > span')
    .first()
    .evaluate((el) => Number(getComputedStyle(el).opacity))
const ASK = '방향은 아직인가요?'
const ANSWER = '발견해보세요.'

test('물음이 먼저 보이고 저절로 제안으로 바뀐다. 다음 화면은 내려가기 전에는 시작하지 않는다', async ({
  page,
}) => {
  await page.goto('/welcome')
  await expect.poll(() => opacity(page, ASK)).toBeGreaterThan(0.95)
  expect(await opacity(page, ANSWER)).toBe(0)
  await expect.poll(() => opacity(page, ANSWER), { timeout: 8000 }).toBeGreaterThan(0.95)
  expect(await opacity(page, ASK)).toBe(0)
  expect(await heroOpacity(page)).toBe(0)

  // 다음 화면으로 내려가면 핵심 문구가 헤더에 가리지 않고 떠오른다
  await page.getByRole('button', { name: /다음 화면으로 내려가기/ }).click()
  await expect.poll(() => heroOpacity(page)).toBeGreaterThan(0.95)
  await expect(page.locator('#welcome-title')).toBeInViewport({ ratio: 1 })
})

test('아래로 내린 뒤 로고를 누르면 맨 위에서 첫 장면부터 다시 나온다', async ({ page }) => {
  await page.goto('/welcome')
  await expect.poll(() => opacity(page, ANSWER), { timeout: 8000 }).toBeGreaterThan(0.95)
  await page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
  )
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500)
  await page.getByRole('link', { name: /핏루트 첫 화면/ }).click()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await expect.poll(() => opacity(page, ASK)).toBeGreaterThan(0.95)
  expect(await opacity(page, ANSWER)).toBe(0)
  expect(await heroOpacity(page)).toBe(0)
  await expect.poll(() => opacity(page, ANSWER), { timeout: 8000 }).toBeGreaterThan(0.95)
})

test('동작 줄이기에서는 두 문장이 겹치지 않고 바로 보인다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/welcome')
  await expect(text(page, ASK)).toBeVisible()
  expect(await opacity(page, ASK)).toBe(1)
  expect(await opacity(page, ANSWER)).toBe(1)
  expect(await heroOpacity(page)).toBe(1)
  const ask = await page.locator('.hook-ask').boundingBox()
  const answer = await page.locator('.hook-answer').boundingBox()
  expect(ask!.y + ask!.height).toBeLessThanOrEqual(answer!.y + 1)
})

test('작은 화면에서도 글자가 가로로 넘치거나 잘리지 않는다', async ({ page }) => {
  await page.goto('/welcome')
  await expect.poll(() => opacity(page, ANSWER), { timeout: 8000 }).toBeGreaterThan(0.95)
  const clipped = await page
    .locator('.hook-mask')
    .evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length)
  expect(clipped).toBe(0)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})

test('가로로 넓고 세로로 낮은 창에서도 첫 장면과 다음 화면이 나타난다', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 500 })
  await page.goto('/welcome')
  await expect.poll(() => opacity(page, ASK)).toBeGreaterThan(0.95)
  await page.getByRole('button', { name: /다음 화면으로 내려가기/ }).click()
  await expect.poll(() => heroOpacity(page)).toBeGreaterThan(0.95)
})
