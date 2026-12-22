import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 목록 위 검색줄(BaseStickyBar)은 상단바 아래에 붙은 동안만 흰 바탕이 된다. 투명하면 뒤의 목록 글자가 겹쳐 보인다.
const TRANSPARENT = 'rgba(0, 0, 0, 0)'

const barColor = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector('main .sticky.top-header')
    return bar ? getComputedStyle(bar).backgroundColor : null
  })

for (const path of ['/community', '/postings', '/jobs', '/experiences']) {
  test(`${path} 검색줄은 붙은 동안 뒤가 비치지 않고, 맨 위로 가면 풀린다`, async ({ page }) => {
    // 목록이 짧아도 막대가 붙을 만큼 내려갈 수 있게 화면을 낮춘다
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 420 })
    await loginAs(page, path)
    await expect(page.locator('main .sticky.top-header')).toBeVisible()
    await expect.poll(() => barColor(page)).toBe(TRANSPARENT)

    // 막대가 상단바 바로 아래에 붙은 자리까지 내린다(목록이 늦게 그려지면 다시 내린다)
    await page.waitForFunction(() => {
      const bar = document.querySelector<HTMLElement>('main .sticky.top-header')!
      const top = parseFloat(getComputedStyle(bar).top)
      const offset = bar.getBoundingClientRect().top - top
      if (offset > 0) window.scrollBy({ top: Math.ceil(offset) + 20, behavior: 'instant' })
      return bar.getBoundingClientRect().top === top
    })
    await expect.poll(() => barColor(page)).toBe('rgb(255, 255, 255)')

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect.poll(() => barColor(page)).toBe(TRANSPARENT)
  })
}
