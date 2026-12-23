import { expect, test, type Page } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

// 메뉴 탭을 옮기면 새 화면은 맨 위에서 시작한다. 같은 화면의 목록 ↔ 달력은 자리를 지킨다(view-switch-scroll.spec.ts).

/** 내용이 낮은 창보다 길어지길 기다렸다가 아래로 내린다 */
async function scrollDown(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        window.scrollTo({ top: 300, behavior: 'instant' })
        return window.scrollY
      }),
    )
    .toBeGreaterThan(100)
}
const scrollY = (page: Page) => page.evaluate(() => window.scrollY)
/** 화면 안으로 끌어오지 않고 누른다(Playwright 의 click 은 대상을 스크롤한다) */
const press = (page: Page, menu: string, name: string) =>
  page
    .getByRole('navigation', { name: menu })
    .getByRole('link', { name, exact: true })
    .evaluate((el: HTMLElement) => el.click())

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 500 })
})

test('마이페이지·설정의 탭을 옮기면 맨 위로 간다', async ({ page }) => {
  await loginAs(page, '/me')
  await scrollDown(page)
  await press(page, '마이페이지 메뉴', '관심 직무')
  await expect(page).toHaveURL(/tab=roles/)
  await expect.poll(() => scrollY(page)).toBe(0)
})

test('넓은 화면: 등록 공고에서 실시간 공고로, 내 실험에서 챌린지로 옮기면 맨 위로 간다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '왼쪽 목록은 넓은 화면에만 있다')
  await loginAs(page, '/postings')
  await scrollDown(page)
  await press(page, '채용 공고 메뉴', '실시간 공고')
  await expect(page).toHaveURL(/tab=live/)
  await expect.poll(() => scrollY(page)).toBe(0)

  await openScreen(page, '/experiments')
  await scrollDown(page)
  await press(page, '실험실 메뉴', '챌린지')
  await expect(page).toHaveURL(/challenges$/)
  await expect.poll(() => scrollY(page)).toBe(0)
})

test('휴대폰 하단 탭: 다른 탭도, 지금 화면의 탭도 누르면 맨 위다', async ({ page, isMobile }) => {
  test.skip(!isMobile, '하단 탭은 휴대폰에만 있다')
  await loginAs(page, '/postings')
  await scrollDown(page)
  await press(page, '하단 탭', '채용 공고')
  await expect.poll(() => scrollY(page)).toBe(0)
  await scrollDown(page)
  await press(page, '하단 탭', '경험 기록')
  await expect(page).toHaveURL(/\/experiences$/)
  await expect.poll(() => scrollY(page)).toBe(0)
})

test('공고 상세: 내려 읽다가 탭을 바꾸면 새 탭의 첫 줄이 탭 줄 바로 아래에 온다', async ({
  page,
}) => {
  await loginAs(page, '/postings/1')
  await page.getByRole('tab', { name: '요구 역량' }).click()
  await page.evaluate(() => window.scrollTo({ top: 9999, behavior: 'instant' }))
  await expect.poll(() => scrollY(page)).toBeGreaterThan(200)
  await page.getByRole('tab', { name: '상세 요강' }).evaluate((el: HTMLElement) => el.click())
  const gap = async () => {
    const bar = (await page.getByRole('tablist', { name: '공고 상세 구역' }).boundingBox())!
    return (await page.locator('#posting-panel-body').boundingBox())!.y - (bar.y + bar.height)
  }
  await expect.poll(gap).toBeGreaterThanOrEqual(0)
})

test('휴대폰의 월간 달력은 글자 대신 점으로 표시해 잘리지 않는다', async ({ page, isMobile }) => {
  await loginAs(page, '/postings?view=calendar')
  const day = page.getByRole('gridcell', { name: /마감 \d+건/ }).first()
  await expect(day).toBeVisible()
  await expect(day.getByText(/^마감/)).toBeVisible({ visible: !isMobile })
  expect(await day.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
})

test('넓은 화면: 지금 보는 화면의 메뉴를 다시 눌러도 맨 위로 가고, 뒤로 가면 보던 자리로 돌아온다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '상단 메뉴와 왼쪽 목록은 넓은 화면에만 있다')
  await loginAs(page, '/postings')
  for (const [menu, name] of [
    ['주 메뉴', '채용 공고'],
    ['채용 공고 메뉴', '등록 공고'],
  ]) {
    await scrollDown(page)
    await press(page, menu, name)
    await expect.poll(() => scrollY(page)).toBe(0)
  }

  await scrollDown(page)
  const kept = await scrollY(page)
  await press(page, '주 메뉴', '경험 기록')
  await expect(page).toHaveURL(/\/experiences$/)
  await expect.poll(() => scrollY(page)).toBe(0)
  await page.goBack()
  await expect(page).toHaveURL(/\/postings$/)
  await expect.poll(() => scrollY(page)).toBe(kept)

  // 쿼리만 다른 메뉴(등록 → 실시간 공고)로 옮겨도 보던 자리를 잃지 않는다
  await press(page, '채용 공고 메뉴', '실시간 공고')
  await expect(page).toHaveURL(/tab=live/)
  await expect.poll(() => scrollY(page)).toBe(0)
  await page.goBack()
  await expect(page).toHaveURL(/\/postings$/)
  await expect.poll(() => scrollY(page)).toBe(kept)
})

test('넓은 화면: 검색한 목록에서 같은 메뉴를 누르면 맨 위로 가고, 뒤로 가면 보던 자리로 돌아온다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '왼쪽 목록은 넓은 화면에만 있다')
  await loginAs(page, '/postings?sort=latest')
  await scrollDown(page)
  const kept = await scrollY(page)
  await press(page, '채용 공고 메뉴', '등록 공고')
  await expect(page).toHaveURL(/\/postings$/)
  await expect.poll(() => scrollY(page)).toBe(0)
  await page.goBack()
  await expect(page).toHaveURL(/sort=latest/)
  await expect.poll(() => scrollY(page)).toBe(kept)
})
