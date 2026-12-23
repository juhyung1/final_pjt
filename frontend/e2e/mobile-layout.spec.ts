import { expect, test, type Page } from '@playwright/test'
import { helpButton, login, openScreen, tourDialog } from './helpers'

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 768
const scrollTo = (page: Page, y: number) => page.evaluate((top) => window.scrollTo(0, top), y)

test.beforeEach(async ({ page }) => {
  await login(page)
})

// 12/21 결정으로 온보딩(도움말)은 홈 화면에만 있다. 도움말 버튼 동작은 홈에서 본다.
test('도움말 버튼은 모바일에서 내리면 숨고 올리면 보인다', async ({ page }) => {
  await openScreen(page, '/')
  await expect(helpButton(page)).toBeVisible()
  await scrollTo(page, 400)
  if (!isMobile(page)) {
    await expect(helpButton(page)).toBeVisible()
    return
  }
  await expect(helpButton(page)).toBeHidden()
  await scrollTo(page, 300)
  await expect(helpButton(page)).toBeVisible()
  const box = await helpButton(page).boundingBox()
  expect(box?.width).toBeGreaterThanOrEqual(44)
  expect(box?.height).toBeGreaterThanOrEqual(44)
})

test('도움말 버튼은 "?"만 보이고 마우스를 올리면 무엇을 여는지 알려 준다', async ({ page }) => {
  await openScreen(page, '/')
  await expect(helpButton(page)).toHaveText('?')
  if (isMobile(page)) return
  await helpButton(page).hover()
  await expect(page.getByRole('tooltip')).toHaveText('온보딩 다시 보기')
})

test('내려간 화면에서 도움말을 닫아도 버튼이 보이고 포커스가 돌아온다', async ({ page }) => {
  await openScreen(page, '/')
  await helpButton(page).click()
  await expect(tourDialog(page)).toBeVisible()
  await scrollTo(page, 400)
  await tourDialog(page).getByRole('button', { name: '건너뛰기' }).click()
  await expect(helpButton(page)).toBeVisible()
  await expect(helpButton(page)).toBeFocused()
})

test('진행 기록 그래프의 글자가 화면에서 10px 이상이다', async ({ page }) => {
  await openScreen(page, '/analysis/progress?tab=preference')
  const chart = page.locator('svg[aria-label="진행 그래프"]')
  await expect(chart).toBeVisible()
  // 화면에 그려진 크기 = 글자 크기 × (그려진 폭 ÷ viewBox 폭)
  const smallest = await chart.evaluate((svg: SVGSVGElement) => {
    const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width
    const sizes = [...svg.querySelectorAll('text')].map((t) =>
      parseFloat(getComputedStyle(t).fontSize),
    )
    return Math.min(...sizes) * scale
  })
  expect(smallest).toBeGreaterThanOrEqual(10)
})

test('경험 상세 제목은 모바일에서 버튼 위 한 줄 폭을 다 쓴다', async ({ page }) => {
  await openScreen(page, '/experiences/1')
  const title = await page.locator('h1').first().boundingBox()
  const remove = await page.getByRole('button', { name: '삭제', exact: true }).first().boundingBox()
  if (!title || !remove) throw new Error('제목이나 삭제 버튼을 찾지 못했다')
  if (isMobile(page)) {
    expect(remove.y).toBeGreaterThanOrEqual(title.y + title.height)
    expect(title.width).toBeGreaterThan((page.viewportSize()?.width ?? 0) * 0.8)
  } else {
    expect(remove.y).toBeLessThan(title.y + title.height)
  }
})

test('직무를 바꿔 고르면 주소와 비교 그래프가 바뀌고, 옛 비교 주소는 같은 화면으로 온다', async ({
  page,
}) => {
  await openScreen(page, '/jobs')
  const compare = page.locator('#compare')
  await compare.getByRole('combobox').nth(1).selectOption({ index: 2 })
  await expect(page).toHaveURL(/\/jobs\?a=1&b=3/)
  await expect(compare.getByRole('heading', { name: '차이 한눈에' })).toBeVisible()
  await expect(compare.getByRole('button', { name: 'AI로 차이 정리하기' })).toBeVisible()

  await page.goto('/jobs/compare?a=1&b=2')
  await expect(page).toHaveURL(/\/jobs\?.*a=1&b=2/)
})
