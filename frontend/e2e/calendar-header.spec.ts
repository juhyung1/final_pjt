import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 큰 달력 머리글 "‹ 2026년 12월 ›": 글자 없는 화살표, 고정된 자리, 공고 달력만 지난달을 막는다.

const prev = (page: Page) => page.getByRole('button', { name: '이전 달', exact: true })
const next = (page: Page) => page.getByRole('button', { name: '다음 달', exact: true })
const title = (page: Page) => page.getByRole('heading', { level: 2, name: /^\d{4}년 \d{1,2}월$/ })

/** 서울의 이번 달 제목 */
function thisMonth() {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
  return `${today.slice(0, 4)}년 ${Number(today.slice(5, 7))}월`
}

for (const [name, path] of [
  ['등록 공고', '/postings?view=calendar'],
  ['실시간 공공기관', '/postings?tab=live&view=calendar'],
] as const) {
  test(`${name} 달력은 지난달로 가지 않고 화살표 자리가 같다`, async ({ page }) => {
    await loginAs(page, path)
    await expect(title(page)).toHaveText(thisMonth())
    await expect(prev(page)).toBeDisabled()
    await expect(prev(page)).toHaveText('‹')
    await expect(next(page)).toHaveText('›')
    // 눌러도 달이 바뀌지 않는다
    await prev(page).evaluate((el: HTMLElement) => el.click())
    await expect(title(page)).toHaveText(thisMonth())

    const places = async () => {
      const [left, right] = [await prev(page).boundingBox(), await next(page).boundingBox()]
      expect(left!.width).toBeGreaterThanOrEqual(44)
      expect(left!.height).toBeGreaterThanOrEqual(44)
      return [Math.round(left!.x), Math.round(right!.x)]
    }
    const first = await places()
    // 1월과 12월을 모두 지난다
    for (let i = 0; i < 13; i += 1) {
      await next(page).click()
      expect(await places()).toEqual(first)
    }
    await expect(prev(page)).toBeEnabled()
    for (let i = 0; i < 13; i += 1) await prev(page).click()
    await expect(title(page)).toHaveText(thisMonth())
    await expect(prev(page)).toBeDisabled()
    await expectNoHorizontalOverflow(page)
  })
}

test('관심 공고의 마감 달력은 지난달로 가지 않는다', async ({ page }) => {
  // mock 의 관심 공고는 메모리에만 있어, 하나 저장한 뒤 새로고침 없이 옮겨 간다
  await loginAs(page, '/postings')
  const heart = page
    .locator('main')
    .getByRole('article')
    .first()
    .getByRole('button', { name: '관심 공고 저장' })
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  await page.evaluate(async () => {
    const path = '/src/router/index.ts'
    await (await import(path)).default.push('/scraps')
  })
  const calendar = page.getByRole('region', { name: '저장한 공고 마감 달력' })
  await expect(title(page)).toHaveText(thisMonth())
  await expect(prev(page)).toBeDisabled()
  await prev(page).evaluate((el: HTMLElement) => el.click())
  await expect(title(page)).toHaveText(thisMonth())
  // 화살표만 보이고 '이전 달'·'다음 달'은 이름으로만 읽힌다
  await expect(calendar.getByText(/이전 달|다음 달/)).toHaveCount(0)
  await next(page).click()
  await expect(title(page)).not.toHaveText(thisMonth())
  await expect(prev(page)).toBeEnabled()
})

test('지원 관리 달력은 지난달도 볼 수 있다', async ({ page }) => {
  await loginAs(page, '/schedules?view=calendar')
  const before = await title(page).textContent()
  await expect(prev(page)).toBeEnabled()
  await prev(page).click()
  await expect(title(page)).not.toHaveText(before!)
})
