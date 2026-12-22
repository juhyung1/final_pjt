import { expect, test, type Page } from '@playwright/test'

// 첫 화면(/welcome): 후크 문장이 저절로 이어지고, 로고를 누르면 처음부터 다시 나오며, 화살표가 다음 구간으로 데려간다.
const line = (page: Page, value: string) =>
  page.locator('.hook .hook-line > span', { hasText: value })
const opacity = (page: Page, value: string) =>
  line(page, value).evaluate((el) => Number(getComputedStyle(el).opacity))
const arrow = (page: Page) => page.getByRole('button', { name: '아래로 내려보기' })
const scrollY = (page: Page) => page.evaluate(() => window.scrollY)
const toBottom = (page: Page) =>
  page.evaluate(() =>
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
  )
const ASK = '방향은 아직인가요?'
const ANSWER = '발견해보세요.'

test('물음이 먼저 보이고 저절로 제안으로 바뀐다', async ({ page }) => {
  await page.goto('/welcome')
  await expect.poll(() => opacity(page, ASK)).toBeGreaterThan(0.95)
  expect(await opacity(page, ANSWER)).toBe(0)
  await expect.poll(() => opacity(page, ANSWER), { timeout: 8000 }).toBeGreaterThan(0.95)
  expect(await opacity(page, ASK)).toBe(0)
})

test('아래로 내린 뒤 로고를 누르면 맨 위에서 첫 장면부터 다시 나온다', async ({ page }) => {
  await page.goto('/welcome')
  await expect.poll(() => opacity(page, ANSWER), { timeout: 8000 }).toBeGreaterThan(0.95)
  await toBottom(page)
  await expect.poll(() => scrollY(page)).toBeGreaterThan(500)
  await page.getByRole('link', { name: /핏루트 첫 화면/ }).click()
  await expect.poll(() => scrollY(page), { timeout: 8000 }).toBe(0)
  await expect.poll(() => opacity(page, ASK)).toBeGreaterThan(0.95)
  await expect.poll(() => opacity(page, ANSWER), { timeout: 8000 }).toBeGreaterThan(0.95)
})

test('화살표를 누르면 다음 구간으로 내려가고, 마지막 구간에서는 사라진다', async ({ page }) => {
  await page.goto('/welcome')
  // 개발 도구 버튼은 배포본에 없는데 화살표 자리에 겹친다
  await page.addStyleTag({ content: '#__vue-devtools-container__ { display: none !important; }' })
  await arrow(page).click()
  // 천천히 내려가므로 자리에 멈출 때까지 기다린다(가는 도중에 옮기면 이동이 다시 덮어쓴다)
  const top = () => page.locator('#flow').evaluate((el) => el.getBoundingClientRect().top)
  await expect.poll(async () => Math.abs(await top()), { timeout: 8000 }).toBeLessThan(2)
  await expect(arrow(page)).toBeVisible()
  await toBottom(page)
  await expect(arrow(page)).toHaveCount(0)
})

test('상단 메뉴의 FLOW 는 TOOLS 와 같은 높이에 내용이 멈춘다', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', '상단 메뉴는 768px 이상에서만 보인다')
  await page.goto('/welcome')
  await page.addStyleTag({ content: '#__vue-devtools-container__ { display: none !important; }' })

  // 메뉴를 눌러 구간 위쪽이 창 위에 닿을 때까지 기다린 뒤, 상단바 아래에서 첫 내용까지의 간격을 잰다
  const gapAfter = async (menu: string, id: string, content: string) => {
    await page.locator(`header nav a[href="#${id}"]`).click()
    await expect
      .poll(
        () => page.locator(`#${id}`).evaluate((el) => Math.abs(el.getBoundingClientRect().top)),
        { message: `${menu} 구간 위쪽에서 멈춘다`, timeout: 8000 },
      )
      .toBeLessThan(2)
    const header = (await page.locator('header').first().boundingBox())!
    const box = (await page.locator(content).first().boundingBox())!
    return box.y - (header.y + header.height)
  }

  const tools = await gapAfter('TOOLS', 'tools', '#tools-title')
  const flow = await gapAfter('FLOW', 'flow', '#flow [role="tablist"]')
  expect(Math.abs(flow - tools)).toBeLessThanOrEqual(12)
})

test('동작 줄이기에서는 제안 문장만 바로 보인다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/welcome')
  await expect(line(page, ANSWER)).toBeVisible()
  expect(await opacity(page, ANSWER)).toBe(1)
  expect(await opacity(page, ASK)).toBe(0)
})

test('글자와 화면이 가로로 넘치지 않는다', async ({ page }) => {
  await page.goto('/welcome')
  await expect.poll(() => opacity(page, ANSWER), { timeout: 8000 }).toBeGreaterThan(0.95)
  const clipped = await page
    .locator('.hook-line')
    .evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).length)
  expect(clipped).toBe(0)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})

test('넓고 낮은 창에서도 기능 시연이 켜진다', async ({ page }) => {
  // 1024px 미만은 기능을 세로로 쌓고, 화면 가운데에 온 기능만 또렷하게 한다
  await page.setViewportSize({ width: 960, height: 400 })
  await page.goto('/welcome')
  const first = page.locator('#flow-record')
  const second = page.locator('#flow-checkin')
  await first.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const itemOpacity = (el: Element) => Number(getComputedStyle(el).opacity)
  await expect.poll(() => first.evaluate(itemOpacity)).toBe(1)
  expect(await second.evaluate(itemOpacity)).toBeLessThan(0.5)
})

test('구간으로 내려가는 도중에 뒤로 가면 이전 화면을 스크롤하지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 400 })
  await page.goto('/signup')
  await page.getByRole('link', { name: '핏루트 첫 화면' }).click()
  await expect(line(page, ANSWER)).toBeAttached()
  await page.addStyleTag({ content: '#__vue-devtools-container__ { display: none !important; }' })
  await arrow(page).click()
  await expect.poll(() => scrollY(page)).toBeGreaterThan(0)
  await page.goBack()
  await expect(page).toHaveURL(/\/signup$/)
  await expect(line(page, ANSWER)).toHaveCount(0)
  // 남은 이동이 있었다면 끝났을 시간(최대 2.4초)만큼 지켜본다. 저장된 자리(맨 위)로 돌아가기만 하고 내려가지 않아야 한다
  const { path, end } = await page.evaluate(async () => {
    const path = [window.scrollY]
    const until = performance.now() + 2500
    while (performance.now() < until) {
      await new Promise(requestAnimationFrame)
      if (window.scrollY !== path.at(-1)) path.push(window.scrollY)
    }
    return { path, end: window.scrollY }
  })
  expect(path).toEqual([...path].sort((x, y) => y - x))
  expect(end).toBe(0)
})

test('카드를 누른 채 구간 밖에서 손을 떼어도 카드가 다시 흐른다', async ({ page }) => {
  await page.goto('/welcome')
  const stage = page.locator('[aria-roledescription="캐러셀"]')
  await page.locator('#tools').evaluate((el) => {
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY, behavior: 'instant' })
  })
  const box = (await stage.boundingBox())!
  const x = box.x + box.width / 2
  await page.mouse.move(x, box.y + 20)
  await page.mouse.down()
  await page.mouse.move(x, box.y - 30)
  await page.mouse.up()
  const turned = () => stage.evaluate((el) => (el.firstElementChild as HTMLElement).style.transform)
  const before = await turned()
  await expect.poll(turned, { timeout: 4000 }).not.toBe(before)
})
