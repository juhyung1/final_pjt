import { expect, test, type Page } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

// 새 알림을 놓치지 않게 하는 움직임(docs/juhyung1/changes/2026-12-22-새-알림-모션-강화.md). 시간은 page.clock 으로 당긴다.
const bell = (page: Page) => page.locator('header button[aria-label^="알림"]')
// 문구로 찾는다(mock 첫 알림). 고치기 전 토스트도 잡혀서, 실패하면 동작 때문이다.
const card = (page: Page) => page.getByRole('status').filter({ hasText: '팀 피드백을 남겼어요' })
const halo = (page: Page) => bell(page).locator('.animate-bell-halo')
const UNSEEN = /ring-danger-600/

/** 지금 안 읽은 알림 하나를 "처음 보는 것"으로 만들고 다시 읽어, 실제 도착과 같은 길(announceArrival)을 탄다. */
async function arrive(page: Page) {
  await page.evaluate(async () => {
    const path = '/src/features/notification/composables/useNotifications.ts'
    const { useNotifications } = await import(/* @vite-ignore */ path)
    const { items, refresh } = useNotifications()
    items.value = items.value.slice(1)
    await refresh(true)
  })
  await expect(card(page)).toBeVisible()
}

/** 고리 요소에 표시를 남기고, 다시 움직였으면(새 요소로 바뀌었으면) 표시가 없다. */
const markHalo = (page: Page) => halo(page).evaluate((el) => el.setAttribute('data-old', ''))
const oldHalo = (page: Page) => bell(page).locator('.animate-bell-halo[data-old]')

async function setHidden(page: Page, hidden: boolean) {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => value })
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

test.beforeEach(async ({ page }) => {
  await page.clock.install()
  await loginAs(page, '/community')
  await openScreen(page, '/community')
  await expect(bell(page)).toHaveAttribute('aria-label', /안 읽은 알림/)
})

test('접속할 때 쌓여 있던 안 읽은 알림만으로는 움직이지 않는다', async ({ page }) => {
  await page.clock.runFor(20_000)
  await expect(bell(page)).not.toHaveClass(UNSEEN)
  await expect(halo(page)).toHaveCount(0)
})

test('도착하면 확인할 때까지 8초마다 다시 움직이고, 알림 창을 열면 멈춘다', async ({ page }) => {
  await arrive(page)
  await expect(bell(page)).toHaveClass(UNSEEN)
  await markHalo(page)
  await page.clock.runFor(8500)
  await expect(halo(page)).toHaveCount(1)
  await expect(oldHalo(page)).toHaveCount(0)

  await bell(page).click()
  await expect(bell(page)).not.toHaveClass(UNSEEN)
  // 돌고 있던 움직임도 바로 멈추고, 다시 시작하지 않는다.
  await expect(halo(page)).toHaveCount(0)
  await expect(bell(page).locator('.animate-bell-shake')).toHaveCount(0)
  await page.clock.runFor(30_000)
  await expect(halo(page)).toHaveCount(0)
})

test('알림 창을 연 채로 온 알림은 한 번만 움직이고 되풀이하지 않는다', async ({ page }) => {
  await bell(page).click()
  await arrive(page)
  await expect(halo(page)).toHaveCount(1)
  await expect(bell(page)).not.toHaveClass(UNSEEN)
  await markHalo(page)
  await page.clock.runFor(30_000)
  await expect(oldHalo(page)).toHaveCount(1)
})

test('일곱 번 되풀이한 뒤에는 움직이지 않고 표시만 남는다', async ({ page }) => {
  await arrive(page)
  for (let i = 0; i < 7; i += 1) await page.clock.runFor(8100)
  await markHalo(page)
  await page.clock.runFor(30_000)
  await expect(oldHalo(page)).toHaveCount(1)
  await expect(bell(page)).toHaveClass(UNSEEN)
})

test('토스트 카드 아무 곳이나 누르면 해당 알림으로 가고 멈춘다', async ({ page }) => {
  await arrive(page)
  await expect(card(page)).toContainText('새 알림 · 팀 피드백')
  // 제목·버튼이 아닌 카드 왼쪽의 종 동그라미를 누른다.
  await card(page).click({ position: { x: 30, y: 30 } })
  await expect(page).toHaveURL(/\/experiences\/1/)
  await expect(card(page)).toHaveCount(0)
  await expect(bell(page)).not.toHaveClass(UNSEEN)
})

test('토스트를 닫으면 이동 없이 멈추고, 저절로 사라진 것만으로는 멈추지 않는다', async ({
  page,
}) => {
  await arrive(page)
  await page.clock.runFor(6500)
  await expect(card(page)).toHaveCount(0)
  await expect(bell(page)).toHaveClass(UNSEEN)

  await arrive(page)
  await card(page).getByRole('button', { name: '알림 닫기' }).click()
  await expect(card(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/community/)
  await expect(bell(page)).not.toHaveClass(UNSEEN)
})

test('숨겨진 탭에서는 쉬고 다시 보면 바로 이어진다', async ({ page }) => {
  await arrive(page)
  await setHidden(page, true)
  await markHalo(page)
  await page.clock.runFor(30_000)
  await expect(oldHalo(page)).toHaveCount(1)
  await setHidden(page, false)
  await expect(oldHalo(page)).toHaveCount(0)
})

test('다른 탭을 보는 동안 온 알림은 알림 창을 열어 뒀어도 못 본 것으로 두고, 돌아오면 한 번 움직인다', async ({
  page,
}) => {
  await bell(page).click()
  await setHidden(page, true)
  await arrive(page)
  await expect(bell(page)).toHaveClass(UNSEEN)
  await markHalo(page)
  await page.clock.runFor(30_000)
  await expect(oldHalo(page)).toHaveCount(1)

  await setHidden(page, false)
  await expect(halo(page)).toHaveCount(1)
  await expect(oldHalo(page)).toHaveCount(0)
  // 열어 둔 알림 창에서 바로 보이므로 되풀이하지 않는다.
  await expect(bell(page)).not.toHaveClass(UNSEEN)
  await markHalo(page)
  await page.clock.runFor(30_000)
  await expect(oldHalo(page)).toHaveCount(1)
})

test('다른 기기에서 모두 읽으면 첫 쪽 밖의 알림도 더 알리지 않는다', async ({ page }) => {
  await arrive(page)
  await expect(bell(page)).toHaveClass(UNSEEN)
  const inFirstPage = await page.evaluate(async () => {
    const at = (path: string) => import(/* @vite-ignore */ path)
    const { noteMockJobFinished } = await at('/src/api/mock/notifications.js')
    const { markAllNotificationsRead } = await at('/src/api/notifications.ts')
    const { useNotifications } = await at(
      '/src/features/notification/composables/useNotifications.ts',
    )
    // 도착한 알림(1번)을 첫 쪽(7개) 밖으로 민 뒤, 이 탭의 읽음 처리를 거치지 않고 서버에서 모두 읽음이 된다.
    for (let id = 901; id <= 908; id += 1) noteMockJobFinished({ id }, { status: 'SUCCEEDED' })
    await markAllNotificationsRead()
    const { items, refresh } = useNotifications()
    await refresh()
    return items.value.some((row: { id: number }) => row.id === 1)
  })
  expect(inFirstPage).toBe(false)
  await expect(bell(page)).not.toHaveClass(UNSEEN)
  await expect(halo(page)).toHaveCount(0)
})

test('동작 줄이기에서는 움직임 없이 색·테두리·글자로 알린다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await arrive(page)
  await expect(bell(page)).toHaveClass(UNSEEN)
  await expect(halo(page)).toBeHidden()
  await expect(card(page)).toContainText('새 알림')
  const running = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((a) => /bell|badge|toast/.test((a as CSSAnimation).animationName ?? '')).length,
  )
  expect(running).toBe(0)
  // 키보드로 "보기"를 눌러도 알림으로 간다.
  await card(page).getByRole('button', { name: '보기' }).press('Enter')
  await expect(page).toHaveURL(/\/experiences\/1/)
})

test('움직임과 토스트가 가로 넘침을 만들지 않고 아래쪽 버튼을 덮지 않는다', async ({ page }) => {
  await arrive(page)
  await page.clock.runFor(1500)
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  const box = (await card(page).boundingBox())!
  const view = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(view.width)
  expect(box.y + box.height).toBeLessThan(view.height - 160)
})
