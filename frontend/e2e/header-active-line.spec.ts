import { expect, test } from '@playwright/test'
import { login, loginAs, openScreen } from './helpers'

test('현재 메뉴의 파란 선이 헤더 아래 선과 같은 줄에 있다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '가운데 메뉴는 넓은 화면에만 있다')
  await login(page)
  await openScreen(page, '/postings')
  const gap = () =>
    page.evaluate(() => {
      const link = document.querySelector('nav[aria-label="주 메뉴"] a[aria-current="page"]')!
      const item = link.parentElement!.getBoundingClientRect()
      const line = item.bottom - parseFloat(getComputedStyle(link, '::after').bottom)
      return Math.abs(line - document.querySelector('header')!.getBoundingClientRect().bottom)
    })
  expect(await gap()).toBeLessThan(0.5)
  await page.getByRole('link', { name: '채용 공고' }).first().hover()
  expect(await gap()).toBeLessThan(0.5)
})

test('세부 메뉴 칸은 위에서 아래로 펼쳐지고, 폭은 로고 왼쪽부터 내 계정 오른쪽까지다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '상단바의 세부 메뉴는 넓은 화면에만 있다')
  await loginAs(page, '/postings')
  // 펼치는 동안 프레임마다 보이는 높이의 비율을 잰다(clip-path 의 아래쪽 값)
  const hidden = page.evaluate(async () => {
    const panel = document.querySelector<HTMLElement>('[data-testid="menu-panel"]')!
    while (getComputedStyle(panel).display === 'none') await new Promise(requestAnimationFrame)
    const seen: number[] = []
    const end = performance.now() + 500
    while (performance.now() < end) {
      const clip = /inset\(\S+ \S+ (?:calc\()?(-?[\d.]+)%/.exec(getComputedStyle(panel).clipPath)
      if (clip) seen.push(Number(clip[1]))
      await new Promise(requestAnimationFrame)
    }
    return seen
  })
  await page.getByRole('navigation', { name: '주 메뉴' }).hover()
  const steps = await hidden
  expect(steps.length).toBeGreaterThan(3)
  expect(steps).toEqual([...steps].sort((a, b) => b - a))

  const panel = (await page.getByTestId('menu-panel').boundingBox())!
  const header = page.locator('header').first()
  const logo = (await header.getByRole('link', { name: 'Fitroute 홈' }).boundingBox())!
  expect(Math.abs(panel.x - logo.x)).toBeLessThanOrEqual(1)
  const right = await header
    .getByRole('button')
    .evaluateAll((els) => Math.max(...els.map((el) => el.getBoundingClientRect().right)))
  expect(Math.abs(panel.x + panel.width - right)).toBeLessThanOrEqual(1)
})
