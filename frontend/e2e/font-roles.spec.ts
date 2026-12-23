import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs, openScreen } from './helpers'

// 글꼴 역할·크기·굵기(12/23 사용자 결정): 제목·버튼은 S-Core Dream, 본문은 NanumSquare Neo, Jalnan 은 첫 화면과 로고만.
const font = (target: Locator) =>
  target.evaluate((el) => {
    const s = getComputedStyle(el)
    return { family: s.fontFamily.split(',')[0].replaceAll(/["']/g, ''), weight: s.fontWeight }
  })

/** 화면에 보이는 글자의 가장 작은 크기와 가장 굵은 굵기, Jalnan 을 쓰는 글자 수 */
const measure = (page: Page) =>
  page.evaluate(() => {
    let minSize = 99
    let maxWeight = 0
    let jalnan = 0
    for (const el of document.body.querySelectorAll('*')) {
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())
      if (!hasText || el.closest('svg') || !(el as HTMLElement).offsetParent) continue
      const s = getComputedStyle(el)
      minSize = Math.min(minSize, parseFloat(s.fontSize))
      maxWeight = Math.max(maxWeight, Number(s.fontWeight))
      if (s.fontFamily.includes('Jalnan')) jalnan += 1
    }
    return { minSize, maxWeight, jalnan }
  })

const SCREENS = [
  '/',
  '/postings',
  '/community',
  '/me',
  '/schedules',
  '/experiences',
  '/experiments',
]

test('로그인한 화면: 가장 작은 글자 11px, 가장 굵은 글자 600, 브랜드 글꼴 없음', async ({
  page,
}, info) => {
  await loginAs(page, '/postings')
  for (const path of SCREENS) {
    await openScreen(page, path)
    const seen = await measure(page)
    expect(seen.minSize, path).toBeGreaterThanOrEqual(11)
    expect(seen.maxWeight, path).toBeLessThanOrEqual(600)
    expect(seen.jalnan, path).toBe(0)
    await expectNoHorizontalOverflow(page)
    if (process.env.SHOT_DIR) {
      const name = path === '/' ? 'home' : path.slice(1)
      await page.screenshot({ path: `${process.env.SHOT_DIR}/${info.project.name}-${name}.png` })
    }
  }
})

test('제목과 버튼은 S-Core Dream, 읽는 글은 NanumSquare Neo 15px, 칩은 12px 그대로다', async ({
  page,
}) => {
  await loginAs(page, '/postings')
  await openScreen(page, '/postings')
  expect(await font(page.getByRole('heading', { level: 1 }).first())).toEqual({
    family: 'S-Core Dream',
    weight: '600',
  })
  expect((await font(page.locator('main button:visible').first())).family).toBe('S-Core Dream')
  const body = await page.evaluate(() => {
    const s = getComputedStyle(document.body)
    return [s.fontFamily.split(',')[0].replaceAll('"', ''), s.fontSize]
  })
  expect(body).toEqual(['NanumSquare Neo', '15px'])
  const chip = page.getByText(/^(D-\d+|D-day|상시 채용|마감됨)$/).first()
  expect(await chip.evaluate((el) => getComputedStyle(el).fontSize)).toBe('12px')
})

test('첫 화면 제목은 브랜드 글꼴을 그대로 쓴다', async ({ page }) => {
  await page.goto('/welcome')
  expect((await font(page.locator('#tools-title'))).family).toBe('Jalnan Gothic')
})
