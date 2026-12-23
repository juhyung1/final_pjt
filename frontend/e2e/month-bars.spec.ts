import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 월별 막대(12/24): 막대 길이와 건수가 맞고, 진행 기록에서는 막대의 합이 "기록 N건"과 같다.
test.beforeEach(async ({ page }) => {
  // 이날의 26주는 6월 28일부터라 일곱 달에 걸친다
  await page.clock.setFixedTime(new Date('2026-12-24T10:00:00+09:00'))
})

const readBars = (page: Page) =>
  page.getByRole('img', { name: /^\d{4}년 \d+월 \d+[건개]$/ }).evaluateAll((els) =>
    els.map((el) => ({
      count: Number(/(\d+)[건개]$/.exec(el.getAttribute('aria-label')!)![1]),
      // 움직임(scaleY)과 상관없는 제 길이
      ratio: (el.lastElementChild as HTMLElement).offsetHeight / (el as HTMLElement).offsetHeight,
    })),
  )

test('진행 기록: 막대의 합이 기록 건수와 같고, 길이는 건수에 비례한다', async ({ page }) => {
  await loginAs(page, '/analysis/progress')
  await expect(page.getByRole('heading', { name: /^기록 \d+건$/ })).toBeVisible()
  const total = Number(
    /\d+/.exec(await page.getByRole('heading', { name: /^기록 \d+건$/ }).innerText())![0],
  )
  const bars = await readBars(page)
  expect(total).toBeGreaterThan(0)
  expect(bars).toHaveLength(7)
  expect(bars.reduce((sum, bar) => sum + bar.count, 0)).toBe(total)
  for (const bar of bars) expect(bar.ratio).toBeCloseTo((bar.count / 5) * 0.8, 1)

  // 막대가 일곱 개여도 달 이름이 서로 겹치지 않는다
  const labels = await page
    .getByText(/^\d+월$/)
    .filter({ visible: true })
    .evaluateAll((els) =>
      els
        .filter((el) => el.className.includes('justify-center'))
        .map((el) => {
          const range = document.createRange()
          range.selectNodeContents(el)
          const { left, right } = range.getBoundingClientRect()
          return { left, right }
        }),
    )
  expect(labels).toHaveLength(7)
  for (let i = 1; i < labels.length; i++)
    expect(labels[i].left).toBeGreaterThanOrEqual(labels[i - 1].right)
  await expectNoHorizontalOverflow(page)
})

test('내 실험: 완료가 1개뿐인 달의 막대가 끝까지 차지 않는다', async ({ page }) => {
  await loginAs(page, '/experiments')
  await expect(page.getByRole('img', { name: '2026년 11월 1개' })).toBeVisible()
  const bars = await readBars(page)
  expect(bars.map((bar) => bar.count)).toEqual([0, 0, 0, 0, 1, 0])
  expect(bars[4].ratio).toBeCloseTo(0.16, 1)
  expect(bars[4].ratio).toBeLessThan(0.2)
})
