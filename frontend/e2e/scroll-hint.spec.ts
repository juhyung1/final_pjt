import { expect, test, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'

// 화면 아래 가운데의 내림 표시: 어느 화면에 뜨는지, 끝에서 사라지는지, 본문·메뉴 조작을 막지 않는지.
const hint = (page: Page) => page.getByRole('button', { name: '아래로 내려보기' })
const height = (page: Page, value: number) =>
  page.setViewportSize({ width: page.viewportSize()?.width ?? 1280, height: value })
const toBottom = (page: Page) =>
  page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
const maxScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)

for (const path of ['/login', '/signup']) {
  test(`${path} 에서도 내릴 곳이 남으면 표시가 뜨고 끝에 닿으면 사라진다`, async ({ page }) => {
    await height(page, 420)
    await page.goto(path)
    await expect(hint(page)).toBeVisible()
    await toBottom(page)
    await expect(hint(page)).toHaveCount(0)
  })
}

test('첫 화면(/welcome)에는 공통 내림 표시를 두지 않는다', async ({ page }) => {
  await page.goto('/welcome')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await maxScroll(page)).toBeGreaterThan(100)
  await expect(hint(page)).toHaveCount(0)
})

test('내릴 곳이 조금뿐인 화면에서도 끝에 닿으면 표시가 사라진다', async ({ page }) => {
  await page.goto('/terms')
  await page.waitForLoadState('networkidle')
  // 내릴 곳이 50px 만 남게 창 높이를 맞춘다
  const full = await page.evaluate(() => document.documentElement.scrollHeight)
  await height(page, full - 50)
  await expect.poll(() => maxScroll(page)).toBe(50)
  await expect(hint(page)).toBeVisible()
  await toBottom(page)
  await expect(hint(page)).toHaveCount(0)
})

test('표시 아래의 입력칸은 그대로 눌리고, 글을 넣는 동안에는 표시를 숨긴다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/experiences/new')
  // 개발 도구 버튼은 배포본에 없는데 넓은 화면에서 표시 자리 아래쪽에 겹친다
  await page.addStyleTag({ content: '#__vue-devtools-container__ { display: none !important; }' })
  await expect(hint(page)).toBeVisible()
  // 입력칸 하나가 표시 자리에 오도록 창 높이를 맞춘다
  const field = page.locator('main input[type="url"], main input[placeholder^="https"]').first()
  const box = await field.boundingBox()
  if (!box) throw new Error('입력칸을 찾지 못했다')
  const offset = await page.evaluate(() => (window.innerWidth < 768 ? 100 : 36))
  await height(page, Math.round(box.y + box.height / 2 + offset))
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(hint(page)).toHaveCSS('pointer-events', 'none')
  const spot = await hint(page).boundingBox()
  if (!spot) throw new Error('표시를 찾지 못했다')
  await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2)
  await expect(field).toBeFocused()
  await expect(hint(page)).toHaveCount(0)
})

test('펼친 전체 메뉴 위에는 표시가 올라오지 않는다', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 1100, '햄버거 메뉴는 1100px 미만에만 있다')
  await login(page)
  await openScreen(page, '/postings')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(hint(page)).toBeVisible()
  const spot = await hint(page).boundingBox()
  if (!spot) throw new Error('표시를 찾지 못했다')
  await page.getByRole('button', { name: '메뉴', exact: true }).click()
  await expect(page.locator('#gnb')).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('#gnb') !== null, [
        spot.x + spot.width / 2,
        spot.y + spot.height / 2,
      ] as const),
    )
    .toBe(true)
})
