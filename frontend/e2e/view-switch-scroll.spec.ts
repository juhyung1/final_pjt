import { expect, test, type Page } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

// 목록 ↔ 달력을 바꿀 때 스크롤이 위로 튀지 않는지 본다. 바뀌는 동안 문서가 잠깐 짧아지면 브라우저가 스크롤을 당기므로
// 끝 위치만 보지 않고 프레임마다 기록한다.

/** "보기 방식" 단추가 상단바 바로 아래에 보이도록 내리고, 내린 위치를 돌려준다. */
async function scrollToToggle(page: Page) {
  return page.getByRole('group', { name: '보기 방식' }).evaluate((group) => {
    const header = document.querySelector('header')?.getBoundingClientRect().height ?? 0
    const top = group.getBoundingClientRect().top + window.scrollY - header - 8
    window.scrollTo({ top, behavior: 'instant' })
    return window.scrollY
  })
}

/** 보기를 바꾸고 1.5초 동안의 가장 작은 scrollY·문서 높이와, 다 그려진 뒤의 값을 돌려준다. */
async function switchView(page: Page, name: '목록' | '달력') {
  await page.evaluate(() => {
    const w = window as unknown as { __minY: number; __minHeight: number }
    w.__minY = window.scrollY
    w.__minHeight = document.documentElement.scrollHeight
    const startedAt = performance.now()
    const record = () => {
      w.__minY = Math.min(w.__minY, window.scrollY)
      w.__minHeight = Math.min(w.__minHeight, document.documentElement.scrollHeight)
      if (performance.now() - startedAt < 1500) requestAnimationFrame(record)
    }
    requestAnimationFrame(record)
  })
  await page.getByRole('button', { name }).click()
  await page.waitForTimeout(1600) // mock 응답과 전환이 끝날 때까지
  return page.evaluate(() => {
    const w = window as unknown as { __minY: number; __minHeight: number }
    return {
      min: w.__minY,
      minHeight: w.__minHeight,
      y: window.scrollY,
      height: document.documentElement.scrollHeight,
      max: document.documentElement.scrollHeight - window.innerHeight,
    }
  })
}

/** 바꾼 화면이 정말 짧은 경우만 그 끝까지 올라가고, 그 밖에는 내내 그대로다. */
async function expectKept(page: Page, name: '목록' | '달력') {
  const before = await scrollToToggle(page)
  expect(before).toBeGreaterThan(0)
  const result = await switchView(page, name)
  const kept = Math.min(before, result.max)
  expect(result.y).toBe(kept)
  expect(result.min).toBeGreaterThanOrEqual(kept)
  return result
}

test.beforeEach(async ({ page }) => {
  // 낮은 창이어야 짧은 화면에서도 내릴 수 있다
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 500 })
})

test('채용 공고: 내린 상태에서 목록 ↔ 달력을 바꿔도 스크롤이 튀지 않는다', async ({ page }) => {
  await loginAs(page, '/postings')
  await openScreen(page, '/postings')
  await expectKept(page, '달력')
  await expect(page.getByRole('heading', { name: /마감 공고 \d+건/ })).toBeVisible()
  await expectKept(page, '목록')
})

test('채용 공고: 달력으로 바로 연 뒤 목록으로 바꿔도 스크롤이 튀지 않는다', async ({ page }) => {
  await loginAs(page, '/postings')
  await openScreen(page, '/postings?view=calendar')
  await expectKept(page, '목록')
})

test('채용 공고: 큰 창에서 달력이 목록보다 짧아도 내린 자리가 그대로다', async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1000 })
  await loginAs(page, '/postings')
  await openScreen(page, '/postings')
  for (const name of ['달력', '목록'] as const) {
    const before = await scrollToToggle(page)
    expect(before).toBeGreaterThan(0)
    const result = await switchView(page, name)
    expect(result.min).toBe(before)
    expect(result.y).toBe(before)
  }
})

test('지원 관리: 내린 상태에서 목록 ↔ 달력을 바꿔도 스크롤이 튀지 않는다', async ({ page }) => {
  await loginAs(page, '/schedules')
  await openScreen(page, '/schedules')
  const applications = page.getByRole('region', { name: '지원 현황' })
  await applications.getByRole('button', { name: /지원 예정/ }).click()
  await page.waitForLoadState('networkidle')
  await expectKept(page, '달력')
  // 목록에서 고른 거르기 값은 주소에 남아 돌아왔을 때 그대로다
  await expect(page).toHaveURL(/view=calendar/)
  await expect(applications).toBeHidden()
  // 목록으로 돌아올 때 지원 현황을 비우고 다시 받지 않으므로 문서가 잠깐도 짧아지지 않는다
  const back = await expectKept(page, '목록')
  expect(back.minHeight).toBeGreaterThanOrEqual(back.height)
  await expect(applications).toBeVisible()
})

test('새로고침 직후 먼저 내리면 저장된 자리로 되돌리지 않는다', async ({ page }) => {
  await loginAs(page, '/postings')
  await page.reload()
  await expect(page.locator('main article').first()).toBeVisible()
  await page.evaluate(() => window.scrollTo({ top: 120, behavior: 'instant' }))
  await page.waitForTimeout(900) // 되돌리기가 기다리는 시간(ROUTE_READY_TIMEOUT 600ms)보다 길게
  expect(await page.evaluate(() => window.scrollY)).toBe(120)
})
