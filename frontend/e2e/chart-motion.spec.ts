import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 그래프·막대 애니메이션과 근거 칸 닫기(12/23). mock 서버만 쓴다.

/** 비교 레이더의 두 번째 직무 모양 */
const SHAPE = '#compare svg polygon.stroke-ink'
const shapeOf = (page: Page) => page.locator(SHAPE).getAttribute('points')

/** 0.6초 넘게 그대로면 움직임이 끝난 것으로 본다 */
async function settledShape(page: Page) {
  let last = ''
  await expect(async () => {
    const before = await shapeOf(page)
    await page.waitForTimeout(600)
    last = (await shapeOf(page)) ?? ''
    expect(last).toBe(before)
  }).toPass({ timeout: 10_000 })
  return last
}

test('직무 비교: 직무를 바꾸면 레이더가 이어지며 바뀌고, 빠르게 바꿔도 마지막 값으로 끝난다', async ({
  page,
}) => {
  await loginAs(page, '/jobs?a=1&b=2')
  await page.locator(SHAPE).scrollIntoViewIfNeeded()
  const first = await settledShape(page)

  await page.evaluate((selector) => {
    const el = document.querySelector(selector)
    if (!el) throw new Error('레이더가 없다')
    const seen: string[] = []
    Object.assign(window, { __shapes: seen })
    new MutationObserver(() => seen.push(el.getAttribute('points') ?? '')).observe(el, {
      attributes: true,
      attributeFilter: ['points'],
    })
  }, SHAPE)
  const select = page.locator('#compare').getByRole('combobox').nth(1)
  await select.selectOption({ index: 2 })
  await select.selectOption({ index: 3 })
  await expect(page).toHaveURL(/a=1&b=4/)
  const last = await settledShape(page)
  expect(last).not.toBe(first)
  const shapes = await page.evaluate(() => (window as unknown as { __shapes: string[] }).__shapes)
  expect(new Set(shapes).size).toBeGreaterThan(3)

  // 움직임 줄이기 설정으로 바로 연 화면의 모양과 같다
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/jobs?a=1&b=4')
  await expect.poll(() => shapeOf(page)).toBe(last)
})

test('움직임 줄이기 설정이면 막대와 그래프에 애니메이션이 없다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await loginAs(page, '/jobs/1')
  await page.getByRole('heading', { name: '요구 역량 빈도' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('heading', { name: '요구 역량 빈도' })).toBeVisible()
  await expect(page.locator('.animate-bar-grow, .animate-ring-grow')).toHaveCount(0)
})

test('새로고침하면 전체 로딩이 걷힌 뒤에 막대가 자란다', async ({ page }) => {
  await loginAs(page, '/jobs/1')
  await page.addInitScript(() => {
    const early: string[] = []
    Object.assign(window, { __early: early })
    document.addEventListener(
      'animationstart',
      (e) => {
        if (!/^(bar|ring)-grow$/.test(e.animationName)) return
        if (document.documentElement.classList.contains('is-booting')) early.push(e.animationName)
      },
      true,
    )
  })
  await page.reload()
  await page.getByRole('heading', { name: '요구 역량 빈도' }).scrollIntoViewIfNeeded()
  await expect(page.locator('.animate-bar-grow').first()).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __early: string[] }).__early)).toEqual(
    [],
  )
})

test('직무 분석: 근거 칸을 닫으면 두 칸이 겹쳐 보이지 않고 초점이 돌아간다', async ({ page }) => {
  await loginAs(page, '/analysis')
  const chart = page.getByRole('group', { name: '직무 4분면 차트' })
  await expect(async () => {
    if (!(await chart.isVisible()))
      await page.getByRole('button', { name: '분석하기' }).click({ timeout: 1000 })
    await expect(chart).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 40_000 })
  const opener = page
    .getByRole('list', { name: '근거가 부족한 직무' })
    .getByRole('button', { name: /프론트엔드 개발자/ })
  await opener.click()
  await expect(page.getByRole('button', { name: '근거 패널 닫기' })).toBeVisible()

  // 닫기를 누른 뒤 0.4초 동안 프레임마다 근거 칸 수를 센다
  const most = await page.evaluate(async () => {
    const panels = () =>
      [...document.querySelectorAll('aside')].filter((el) =>
        el.textContent?.includes('기록하러 가기'),
      ).length
    document.querySelector<HTMLElement>('[aria-label="근거 패널 닫기"]')?.click()
    let max = 0
    const end = performance.now() + 400
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame)
      max = Math.max(max, panels())
    }
    return max
  })
  expect(most).toBe(1)
  await expect(page.getByRole('button', { name: '근거 패널 닫기' })).toHaveCount(0)
  await expect(opener).toBeFocused()
})

/** 분석을 실행해 4분면이 보일 때까지 기다린다. mock 경험이 분석 기간에 들어 점이 찍히도록 날짜를 11/30 으로 둔다 */
async function openQuadrant(page: Page) {
  await page.clock.setSystemTime('2026-11-30T03:00:00Z')
  await loginAs(page, '/analysis')
  const chart = page.getByRole('group', { name: '직무 4분면 차트' })
  await expect(async () => {
    if (!(await chart.isVisible()))
      await page.getByRole('button', { name: '분석하기' }).click({ timeout: 1000 })
    await expect(chart).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 40_000 })
  await chart.scrollIntoViewIfNeeded()
  return chart
}

test('4분면의 점은 모두 커졌다 작아졌다 하고, 누르는 자리는 움직이지 않는다', async ({ page }) => {
  const chart = await openQuadrant(page)
  const dots = chart.getByTestId('quadrant-dot')
  await expect(dots.first()).toBeVisible()
  await page.waitForTimeout(1200) // 처음 나타나는 움직임이 끝날 때까지

  // 한 번 되풀이하는 2.4초 동안 프레임마다 점 폭과 버튼 폭을 잰다
  const sizes = await dots.evaluateAll(async (els) => {
    const list = els.map(() => ({ dot: [] as number[], button: [] as number[] }))
    const end = performance.now() + 2600
    while (performance.now() < end) {
      await new Promise(requestAnimationFrame)
      els.forEach((el, i) => {
        list[i].dot.push(el.getBoundingClientRect().width)
        list[i].button.push(el.parentElement!.getBoundingClientRect().width)
      })
    }
    return list
  })
  expect(sizes.length).toBeGreaterThan(0)
  for (const { dot, button } of sizes) {
    expect(Math.max(...dot) / Math.min(...dot)).toBeGreaterThan(1.3)
    expect(Math.max(...button) - Math.min(...button)).toBeLessThan(0.5)
  }
})

test('움직임 줄이기 설정이면 4분면의 점이 가만히 있다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const chart = await openQuadrant(page)
  await expect(chart.getByTestId('quadrant-dot').first()).toHaveCSS('animation-name', 'none')
})
