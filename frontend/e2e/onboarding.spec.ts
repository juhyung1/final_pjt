import { expect, test, type Page } from '@playwright/test'
import { helpButton, login, tourDialog } from './helpers'

// 온보딩(12/22 피드백): 홈에서 상단 대메뉴 5개를 하나씩 짚는다. 1100px 미만에서는 전체 메뉴를 펼쳐 같은 순서로 짚는다.
const MENUS = ['경험 기록', '직무 분석', '실험실', '채용 공고', '커뮤니티']

const isNarrow = (page: Page) => (page.viewportSize()?.width ?? 0) < 1100
const scrollY = (page: Page) => page.evaluate(() => window.scrollY)
const mobileMenu = (page: Page) => page.locator('#gnb')
const button = (page: Page, name: string) =>
  tourDialog(page).getByRole('button', { name, exact: true })

/** 이 이름의 메뉴(상단바 링크 또는 전체 메뉴 제목)가 화면 안에 보이고 밝은 틀 안에 있으며, 말풍선이 가리지 않는다. */
async function expectStep(page: Page, index: number) {
  const name = MENUS[index]
  await expect(page.getByRole('dialog', { name })).toBeVisible()
  await expect(tourDialog(page)).toContainText(`${index + 1} / ${MENUS.length}`)
  // 전체 메뉴의 메뉴 이름은 p(#gnb 안), 상단바의 메뉴 이름은 링크다. 폭을 바꾼 직후에는 접히는 중인 전체 메뉴가 잠깐 남는다.
  const target = page
    .locator(isNarrow(page) ? '#gnb [data-tour^="menu-"]' : 'header a[data-tour^="menu-"]')
    .filter({ hasText: name })
  await expect(target).toHaveText(name)
  await expect(target).toBeInViewport({ ratio: 1 })
  await expect
    .poll(async () => {
      const t = (await target.boundingBox())!
      const spot = (await page.getByTestId('tour-spot').boundingBox())!
      const tip = (await tourDialog(page).boundingBox())!
      return {
        // 틀이 대상을 감싼다(여백 6px, 전환이 끝날 때까지 기다린다)
        spotted: Math.abs(spot.x + 6 - t.x) <= 1 && Math.abs(spot.y + 6 - t.y) <= 1,
        covered: tip.y < t.y + t.height && tip.y + tip.height > t.y,
      }
    })
    .toEqual({ spotted: true, covered: false })
  expect(await scrollY(page)).toBe(0)
}

async function expectClosedAtTop(page: Page) {
  await expect(tourDialog(page)).toHaveCount(0)
  await expect(mobileMenu(page)).toHaveCount(0)
  await expect.poll(() => scrollY(page)).toBe(0)
  await expect(helpButton(page)).toBeFocused()
}

test.beforeEach(async ({ page }) => {
  await login(page)
})

test('처음 온 회원에게 대메뉴 5개를 차례로 짚고, 끝내면 메뉴를 닫고 홈 맨 위에 둔다', async ({
  page,
}) => {
  for (let i = 0; i < MENUS.length; i++) {
    await expectStep(page, i)
    await button(page, i === MENUS.length - 1 ? '완료' : '다음').click()
  }
  await expectClosedAtTop(page)
  // 한 번 본 회원에게는 다시 저절로 뜨지 않는다
  await page.reload()
  await expect(helpButton(page)).toBeVisible()
  await page.waitForTimeout(1000)
  await expect(tourDialog(page)).toHaveCount(0)
})

test('방향키로 옮기고 Esc 로 건너뛰며, 내려간 화면에서 다시 열어도 맨 위에서 안내한다', async ({
  page,
  isMobile,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expectStep(page, 0)
  await expect(tourDialog(page)).toBeFocused()
  // 화살표 안내는 키보드를 쓰는 기기에서만 보인다
  await expect(tourDialog(page).getByText('키로 이동')).toBeVisible({
    visible: !isMobile,
  })
  await page.keyboard.press('ArrowRight')
  await expectStep(page, 1)
  await page.keyboard.press('ArrowLeft')
  await expectStep(page, 0)
  await page.keyboard.press('Escape')
  await expectClosedAtTop(page)

  await page.evaluate(() => window.scrollTo(0, 60))
  await expect.poll(() => scrollY(page)).toBe(60)
  await helpButton(page).click()
  await expectStep(page, 0)
  await button(page, '건너뛰기').click()
  await expectClosedAtTop(page)
})

test('도중에 창 폭이 바뀌어도 같은 단계의 메뉴를 계속 짚는다', async ({ page }) => {
  const original = page.viewportSize()!
  const other = isNarrow(page) ? { width: 1280, height: 900 } : { width: 768, height: 1024 }
  await expectStep(page, 0)
  for (let i = 1; i < MENUS.length; i++) {
    await button(page, '다음').click()
    await expectStep(page, i)
  }
  await page.setViewportSize(other)
  await expectStep(page, MENUS.length - 1)
  if (!isNarrow(page)) await expect(mobileMenu(page)).toHaveCount(0)
  await page.setViewportSize(original)
  await expectStep(page, MENUS.length - 1)
  await button(page, '완료').click()
  await expectClosedAtTop(page)
})

test('창 높이만 낮아져도 짚던 메뉴를 다시 보이는 곳으로 올린다', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await expectStep(page, 0)
  for (let i = 1; i < MENUS.length; i++) await button(page, '다음').click()
  await expectStep(page, MENUS.length - 1)
  await page.setViewportSize({ width: 768, height: 360 })
  await expectStep(page, MENUS.length - 1)
})

test('포커스가 펼쳐진 메뉴 안에 있어도 Esc 로 안내를 끝낸다', async ({ page }) => {
  test.skip(!isNarrow(page), '전체 메뉴는 1100px 미만에만 있다')
  await expectStep(page, 0)
  await mobileMenu(page).getByRole('link').first().focus()
  await page.keyboard.press('Escape')
  await expectClosedAtTop(page)
})

test('펼쳐진 메뉴를 닫기 버튼으로 닫으면 안내도 끝난다', async ({ page }) => {
  test.skip(!isNarrow(page), '햄버거 버튼은 1100px 미만에만 있다')
  await expectStep(page, 0)
  const toggle = page.getByRole('button', { name: '메뉴', exact: true })
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await toggle.click()
  await expectClosedAtTop(page)
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  // 안내가 끝난 뒤에는 직접 여닫는 메뉴가 평소대로 동작한다
  await toggle.click()
  await expect(mobileMenu(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(mobileMenu(page)).toHaveCount(0)
})
