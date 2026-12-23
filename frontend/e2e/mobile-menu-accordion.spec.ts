import { expect, test, type Locator, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 모바일 전체 메뉴의 분류는 처음에 모두 접혀 있고, 누르거나(터치·키보드) 마우스를 올린 하나만 펼친다.
const CATEGORIES = ['경험 기록', '직무 분석', '실험실', '채용 공고', '커뮤니티']

const menuOf = (page: Page) => page.locator('#gnb')
const category = (page: Page, name: string) =>
  menuOf(page).getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => menuOf(page).getByRole('link', { name, exact: true })

async function expectOnlyOpen(page: Page, open: string | null) {
  for (const name of CATEGORIES) {
    await expect(category(page, name)).toHaveAttribute('aria-expanded', String(name === open))
  }
}

async function openMenu(page: Page) {
  await loginAs(page, '/jobs')
  await page.getByRole('button', { name: '메뉴', exact: true }).click()
  await expect(menuOf(page)).toBeVisible()
}

async function center(target: Locator) {
  const box = await target.boundingBox()
  if (!box) throw new Error('대상을 찾지 못했다')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test.describe('터치', () => {
  test.beforeEach(async ({ page, hasTouch }) => {
    test.skip(!hasTouch, '터치 화면에서만 확인한다')
    await openMenu(page)
  })

  test('처음에는 모두 접혀 있고, 누른 분류 하나만 바로 아래에 펼친다', async ({ page }) => {
    await expectOnlyOpen(page, null)
    await expect(link(page, '직무 목록·비교')).toBeHidden()
    // 접혀 있어도 지금 화면이 속한 분류는 강조색이다
    await expect(category(page, '직무 분석')).toHaveClass(/text-primary-800/)
    for (const name of CATEGORIES) {
      // 44px 이어도 자리가 소수라 43.99999 로 재질 때가 있다
      const { height } = (await category(page, name).boundingBox())!
      expect(Math.round(height * 100) / 100).toBeGreaterThanOrEqual(44)
    }

    await category(page, '직무 분석').tap()
    await expectOnlyOpen(page, '직무 분석')
    await expect(link(page, '직무 목록·비교')).toBeVisible()
    const button = (await category(page, '직무 분석').boundingBox())!
    const first = (await link(page, '내 직무 분석').boundingBox())!
    expect(first.y).toBeGreaterThanOrEqual(button.y + button.height - 1)

    await category(page, '커뮤니티').tap()
    await expectOnlyOpen(page, '커뮤니티')
    await expect(link(page, '직무 목록·비교')).toBeHidden()

    await category(page, '커뮤니티').tap()
    await expectOnlyOpen(page, null)
  })

  test('펼친 세부 항목을 누르면 그 화면으로 가고 메뉴가 닫힌다', async ({ page }) => {
    await category(page, '채용 공고').tap()
    await link(page, '관심 공고').tap()
    await expect(page).toHaveURL(/\/scraps$/)
    await expect(menuOf(page)).toHaveCount(0)
  })
})

test.describe('마우스(768px)', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', '마우스가 있는 화면에서만 확인한다')
    await page.setViewportSize({ width: 768, height: 1000 })
    await openMenu(page)
  })

  // 펼친 분류가 바뀔 때마다 이름을 모은다. 연달아 열리거나 깜빡이면 여기에 남는다.
  async function watchOpenings(page: Page) {
    await menuOf(page).evaluate((menu) => {
      const log: string[] = []
      Object.assign(window, { openings: log })
      new MutationObserver((records) => {
        for (const record of records) {
          const el = record.target as HTMLElement
          if (el.getAttribute('aria-expanded') === 'true') log.push(el.textContent!.trim())
        }
      }).observe(menu, { subtree: true, attributeFilter: ['aria-expanded'] })
    })
  }
  const openings = (page: Page) =>
    page.evaluate(() => (window as unknown as { openings: string[] }).openings)

  // 분류가 접히고 펴진 뒤(전환 끝)에도 상태가 그대로인지 보려고 기다린다.
  const settle = (page: Page) => page.waitForTimeout(600)

  async function hoverCategory(page: Page, name: string) {
    const box = await category(page, name).boundingBox()
    if (!box) throw new Error('대상을 찾지 못했다')
    const to = await center(category(page, name))
    // 위 분류가 접히면 다음 분류가 가만히 있던 포인터 밑으로 올라올 수 있고, 그때는 열지 않는 것이 규칙이다.
    // 버튼 바로 위에서 들어가 "포인터가 스스로 들어온 것"이 되게 한다.
    await page.mouse.move(to.x, box.y - 4)
    await page.mouse.move(to.x, to.y, { steps: 4 })
    await expect(category(page, name)).toHaveAttribute('aria-expanded', 'true')
    await settle(page)
  }

  test('위에서 아래로 옮겨 가면 올린 분류 하나만 열리고 연달아 열리지 않는다', async ({ page }) => {
    await watchOpenings(page)
    for (const name of CATEGORIES) {
      await hoverCategory(page, name)
      await expectOnlyOpen(page, name)
    }
    expect(await openings(page)).toEqual(CATEGORIES)
  })

  test('위 분류가 접혀 포인터 밑이 바뀌어도 가만히 있거나 1px 흔들리면 그대로다', async ({
    page,
  }) => {
    await hoverCategory(page, '직무 분석')
    await watchOpenings(page)
    const at = await center(category(page, '실험실'))
    await page.mouse.move(at.x, at.y, { steps: 4 })
    await expect(category(page, '실험실')).toHaveAttribute('aria-expanded', 'true')
    await settle(page)
    await page.mouse.move(at.x + 1, at.y + 1)
    await settle(page)
    await expectOnlyOpen(page, '실험실')
    expect(await openings(page)).toEqual(['실험실'])
  })

  test('빠르게 지나가면 열지 않는다', async ({ page }) => {
    await watchOpenings(page)
    const from = await center(category(page, '경험 기록'))
    const to = await center(menuOf(page).getByRole('button', { name: '로그아웃' }))
    await page.mouse.move(from.x, from.y - 40)
    await page.mouse.move(to.x, to.y, { steps: 12 })
    await settle(page)
    expect(await openings(page)).toEqual([])
  })

  test('펼친 세부 항목으로 내려가 누를 수 있다', async ({ page }) => {
    await hoverCategory(page, '채용 공고')
    const target = await center(link(page, '관심 공고'))
    await page.mouse.move(target.x, target.y, { steps: 10 })
    await settle(page)
    await expectOnlyOpen(page, '채용 공고')
    await page.mouse.down()
    await page.mouse.up()
    await expect(page).toHaveURL(/\/scraps$/)
    await expect(menuOf(page)).toHaveCount(0)
  })

  test('올려서 연 직후 눌러도 닫히지 않고, 한 번 더 누르면 닫힌다', async ({ page }) => {
    await hoverCategory(page, '경험 기록')
    await category(page, '경험 기록').click()
    await expectOnlyOpen(page, '경험 기록')
    await category(page, '경험 기록').click()
    await expectOnlyOpen(page, null)
  })

  test('키보드: 초점만으로는 열지 않고 Enter·Space 로 여닫으며, 접힌 항목은 탭에서 빠진다', async ({
    page,
  }) => {
    await category(page, '경험 기록').focus()
    await settle(page)
    await expectOnlyOpen(page, null)
    await page.keyboard.press('Tab')
    await expect(category(page, '직무 분석')).toBeFocused()

    await page.keyboard.press('Enter')
    await expectOnlyOpen(page, '직무 분석')
    await page.keyboard.press('Tab')
    await expect(link(page, '내 직무 분석')).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Space')
    await expectOnlyOpen(page, null)
    await page.keyboard.press('Tab')
    await expect(category(page, '실험실')).toBeFocused()
  })
})
