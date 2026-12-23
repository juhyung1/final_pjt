import { expect, test, type Locator, type Page } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

// 모바일 전체 메뉴는 화면보다 길 수 있다. 메뉴 안을 끝까지 내리면 맨 아래 버튼이 화면 안에 다 들어오고 눌려야 한다.
async function expectLastButtonReachable(page: Page, role: 'link' | 'button', name: string) {
  await page.getByRole('button', { name: '메뉴', exact: true }).click()
  const menu = page.locator('#gnb')
  await expect(menu).toBeVisible()
  const last = menu.getByRole(role, { name, exact: true })
  await menu.evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await expect(last).toBeInViewport({ ratio: 1 })
  // 하단 탭바 같은 다른 요소에 가려지지 않고 실제로 눌리는지까지 본다(누르지는 않는다)
  await last.click({ trial: true })
}

test.beforeEach(({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 1100, '모바일 전체 메뉴는 1100px 미만에만 있다')
})

test('비회원: 메뉴를 끝까지 내리면 회원가입 버튼이 화면 안에 있다', async ({ page }) => {
  await page.goto('/terms') // 로그인 전용이라 비회원은 공개 화면(약관)에서 메뉴를 본다
  await expectLastButtonReachable(page, 'link', '회원가입')
})

test('회원: 메뉴를 끝까지 내리면 로그아웃 버튼이 화면 안에 있다', async ({ page }) => {
  await loginAs(page, '/postings')
  await expectLastButtonReachable(page, 'button', '로그아웃')
})

test('회원: 직무 목록 메뉴는 없고, 직무 비교를 누르면 선택된 것으로 보인다', async ({ page }) => {
  await loginAs(page, '/analysis')
  const open = () => page.getByRole('button', { name: '메뉴', exact: true }).click()
  const menu = page.locator('#gnb')
  // 세부 메뉴는 분류를 펼쳐야 보인다
  const expand = () => menu.getByRole('button', { name: '직무 분석', exact: true }).click()
  await open()
  await expand()
  await menu.getByRole('link', { name: '직무 비교' }).click()
  await expect(page).toHaveURL(/\/jobs$/)
  await open()
  await expand()
  await expect(menu.getByRole('link', { name: '직무 비교' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(menu.getByRole('link', { name: '직무 목록' })).toHaveCount(0)
  await expect(menu.locator('a[aria-current="page"]')).toHaveText(['직무 비교'])
})

// 떠 있는 버튼과 메뉴가 겹치는 자리의 한가운데에서 맨 위에 있는 것이 메뉴인지 본다. 겹치지 않으면 확인할 것이 없어 실패로 둔다.
async function expectMenuCovers(page: Page, floating: Locator) {
  const menu = page.locator('#gnb')
  await expect(menu).toBeVisible()
  await expect(floating).toBeVisible()
  await expect
    .poll(async () => {
      const a = await menu.boundingBox()
      const b = await floating.boundingBox()
      if (!a || !b) return '상자 없음'
      const left = Math.max(a.x, b.x)
      const right = Math.min(a.x + a.width, b.x + b.width)
      const top = Math.max(a.y, b.y)
      const bottom = Math.min(a.y + a.height, b.y + b.height)
      if (right - left < 4 || bottom - top < 4) return '겹치지 않음'
      return page.evaluate(
        ([x, y]) => (document.elementFromPoint(x, y)?.closest('#gnb') ? '메뉴' : '떠 있는 버튼'),
        [(left + right) / 2, (top + bottom) / 2] as const,
      )
    })
    .toBe('메뉴')
}

// 그 자리를 손가락처럼 누른다. click() 은 고정된 상단바의 버튼을 화면 가운데로 맞추려고 페이지를 움직여 떠 있는 버튼이 숨거나 사라진다.
async function tap(page: Page, target: Locator) {
  await expect(target).toBeVisible()
  const box = (await target.boundingBox())!
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
}

for (const name of ['AI 도우미 열기', '이 화면 도움말 보기', '맨 위로']) {
  test(`펼친 메뉴는 "${name}" 버튼보다 위에 있고, 메뉴를 닫으면 버튼이 다시 눌린다`, async ({
    page,
  }) => {
    // 화면이 길면 메뉴가 버튼까지 내려오지 않아, 겹치는 높이로 맞춘다
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 700 })
    await loginAs(page, '/postings')
    await openScreen(page, '/')
    // "맨 위로"는 내려야 나오고, 나머지 둘은 내리면 숨는다
    const y = name === '맨 위로' ? 900 : 0
    await page.evaluate((top) => window.scrollTo(0, top), y)
    const floating = page.getByRole('button', { name, exact: true })
    const toggle = page.getByRole('button', { name: '메뉴', exact: true })
    const menu = page.locator('#gnb')
    await floating.click({ trial: true })
    await tap(page, toggle)
    await expect(menu).toBeVisible()
    await menu.evaluate((el) => Promise.allSettled(el.getAnimations().map((a) => a.finished)))
    // 분류 하나를 펼쳐 메뉴를 화면 아래까지 늘린다
    await tap(page, menu.getByRole('button', { name: '채용 공고', exact: true }))
    await expectMenuCovers(page, floating)
    await tap(page, toggle)
    await expect(menu).toHaveCount(0)
    await floating.click({ trial: true })
    expect(await page.evaluate(() => window.scrollY)).toBe(y)
  })
}
