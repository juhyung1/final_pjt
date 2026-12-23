import { expect, test, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'

// 화면 아래 가운데의 내림 표시: 어느 화면에 뜨는지, 본문을 다 볼 때까지 남는지, 본문·메뉴 조작을 막지 않는지.
const hint = (page: Page) => page.getByRole('button', { name: '아래로 내려보기' })
const height = (page: Page, value: number) =>
  page.setViewportSize({ width: page.viewportSize()?.width ?? 1280, height: value })
const toBottom = (page: Page) =>
  page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
/** 마지막 본문(#main 안)의 아래끝을 문서 위 기준으로 잰다. */
const contentEnd = (page: Page) =>
  page.evaluate(() =>
    Math.ceil(
      Math.max(
        ...[...document.querySelectorAll('#main > *')]
          .filter((el) => !['fixed', 'absolute'].includes(getComputedStyle(el).position))
          .map((el) => el.getBoundingClientRect().bottom + window.scrollY),
      ),
    ),
  )
/** 본문을 가리지 않고 보이는 높이. 모바일 하단 탭바가 있으면 그만큼 줄어든다. */
const visibleHeight = (page: Page) =>
  page.evaluate(() => {
    const tabBar = document.querySelector('nav[aria-label="하단 탭"]')?.getBoundingClientRect()
    return tabBar && tabBar.height > 0 ? tabBar.top : window.innerHeight
  })
const scrollTo = (page: Page, y: number) => page.evaluate((top) => window.scrollTo(0, top), y)
const showToast = (page: Page, placement?: 'top-right') =>
  page.evaluate(async (where) => {
    const path = '/src/features/notification/composables/useToast.ts'
    const { useToast } = await import(/* @vite-ignore */ path)
    useToast().showToast({ title: '표시 겹침 확인', placement: where })
  }, placement)

for (const path of ['/login', '/signup']) {
  test(`${path} 에서도 내릴 곳이 남으면 표시가 뜨고 끝에 닿으면 사라진다`, async ({ page }) => {
    await height(page, 420)
    await page.goto(path)
    await expect(hint(page)).toBeVisible()
    await toBottom(page)
    await expect(hint(page)).toHaveCount(0)
  })
}

test('첫 화면(/welcome)에는 자기 내림 표시 하나만 있다', async ({ page }) => {
  await page.goto('/welcome')
  await expect(page.getByRole('heading', { level: 1 })).toBeAttached()
  await expect(hint(page)).toHaveCount(1)
})

test('본문 끝이 조금만 남은 화면은, 끝이 보이면 푸터가 남아 있어도 사라진다', async ({ page }) => {
  await page.goto('/terms')
  await page.waitForLoadState('networkidle')
  // 본문이 50px 만 화면 아래에 남게 창 높이를 맞춘다
  await height(page, (await contentEnd(page)) - 50)
  await expect(hint(page)).toBeVisible()
  await scrollTo(page, 50)
  await expect(hint(page)).toHaveCount(0)
  // 본문은 다 봤지만 아래 여백·푸터는 더 내릴 수 있다
  const rest = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight - window.scrollY,
  )
  expect(rest).toBeGreaterThan(2)
})

test('한 화면에 본문이 다 들어오면 뜨지 않는다', async ({ page }) => {
  await page.goto('/terms')
  await page.waitForLoadState('networkidle')
  await height(page, (await contentEnd(page)) + 20)
  await page.waitForTimeout(300)
  await expect(hint(page)).toHaveCount(0)
})

test('내려가는 동안 계속 남고, 본문 끝이 보이면 사라졌다가 올리면 다시 뜬다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  await expect(hint(page)).toBeVisible()
  const end = await contentEnd(page)
  const visible = await visibleHeight(page)
  expect(end - visible).toBeGreaterThan(300)

  // 80px 를 훌쩍 넘게 내려와도 본문이 남아 있으면 그대로다. 탭바에 30px 가려진 때도 남는다.
  await scrollTo(page, Math.round((end - visible) / 2))
  await expect(hint(page)).toBeVisible()
  await scrollTo(page, Math.round(end - visible - 30))
  await page.waitForTimeout(300)
  await expect(hint(page)).toBeVisible()

  await scrollTo(page, Math.ceil(end - visible))
  await expect(hint(page)).toHaveCount(0)
  await toBottom(page)
  await expect(hint(page)).toHaveCount(0)
  await scrollTo(page, 0)
  await expect(hint(page)).toBeVisible()
})

test('아래 가운데 토스트가 떠 있는 동안에는 숨고, 오른쪽 위 알림은 상관없다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  await expect(hint(page)).toBeVisible()
  await showToast(page)
  await expect(page.getByRole('status').filter({ hasText: '표시 겹침 확인' })).toBeVisible()
  await expect(hint(page)).toHaveCount(0)
  await page.getByRole('button', { name: '알림 닫기' }).click()
  await expect(hint(page)).toBeVisible()
  await showToast(page, 'top-right')
  await expect(page.getByRole('status').filter({ hasText: '표시 겹침 확인' })).toBeVisible()
  await expect(hint(page)).toBeVisible()
})

test('아래에 버튼·링크가 깔려도 화살표가 눌려 내려가고, 흐린 띠는 클릭을 통과시킨다', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await login(page)
  await openScreen(page, '/postings')
  // 개발 도구 버튼은 배포본에 없는데 넓은 화면에서 표시 자리 아래쪽에 겹친다
  await page.addStyleTag({ content: '#__vue-devtools-container__ { display: none !important; }' })
  await expect(hint(page)).toBeVisible()
  // 공고 카드(전체가 링크)가 표시 자리에 오도록 창 높이를 맞춘다
  const card = (await page.locator('main article').nth(1).boundingBox())!
  const offset = await page.evaluate(() => (window.innerWidth < 768 ? 100 : 36))
  await height(page, Math.round(card.y + card.height / 2 + offset))
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(hint(page)).toBeVisible()

  const fade = page.getByTestId('scroll-hint-fade')
  await expect(fade).not.toHaveCSS('backdrop-filter', 'none')
  const band = (await fade.boundingBox())!
  const arrow = (await hint(page).boundingBox())!
  const middle = (b: { y: number; height: number }) => b.y + b.height / 2
  expect(Math.abs(middle(band) - middle(arrow))).toBeLessThan(2)
  const passes = await fade.evaluate((el) => getComputedStyle(el).pointerEvents)
  expect(passes).toBe('none')

  await page.mouse.click(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(80)
  await expect(page).toHaveURL(/\/postings$/)
  // 본문이 더 남아 있으면 내려온 뒤에도 그대로이고, 끝에 닿으면 사라진다
  await expect(hint(page)).toBeVisible()
  await toBottom(page)
  await expect(hint(page)).toHaveCount(0)
})

test('글을 넣는 동안에는 표시를 숨긴다', async ({ page }) => {
  await login(page)
  // 작성 화면은 단계로 나뉘어 짧다. 표시가 뜨게 창 높이를 줄인다
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 1280, height: 500 })
  await openScreen(page, '/experiences/new')
  await expect(hint(page)).toBeVisible()
  // 전체 로딩이 걷혀야 초점을 받는다(덮여 있는 동안 아래는 inert 다)
  await expect(page.locator('#boot-loading')).toHaveCount(0)
  await page.locator('main input[type="text"]').first().focus()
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
  // 분류가 모두 접힌 메뉴는 짧아서, 분류 하나를 펼쳐 표시 자리까지 덮게 한다
  await page.locator('#gnb').getByRole('button', { name: '채용 공고', exact: true }).click()
  await expect
    .poll(() =>
      page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('#gnb') !== null, [
        spot.x + spot.width / 2,
        spot.y + spot.height / 2,
      ] as const),
    )
    .toBe(true)
})
