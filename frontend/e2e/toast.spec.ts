import { expect, test, type Page } from '@playwright/test'
import { login, loginAs, openScreen } from './helpers'

// 모든 토스트는 모양이 같다(어두운 알약, 5초, 닫기). 자리만 다르다: 새 알림·도우미 답변은 오른쪽 위, 나머지는 아래 가운데.
const TITLE = '토스트 모양 확인'
const toast = (page: Page, text = TITLE) => page.getByRole('status').filter({ hasText: text })
const show = (page: Page, extra: Record<string, unknown> = {}) =>
  page.evaluate(
    async (message) => {
      const path = '/src/features/notification/composables/useToast.ts'
      const { useToast } = await import(/* @vite-ignore */ path)
      useToast().showToast(message)
    },
    { title: TITLE, ...extra },
  )
/** 등장 움직임이 끝난 뒤의 자리 */
async function settled(page: Page, text = TITLE) {
  const card = toast(page, text)
  await expect(card).toBeVisible()
  await card.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished.catch(() => {}))),
  )
  return (await card.boundingBox())!
}
/** 고정 요소가 쓰는 화면 너비. 스크롤바 자리(scrollbar-gutter)는 빠진다. */
const layoutWidth = (page: Page) => page.evaluate(() => document.body.getBoundingClientRect().width)

async function expectSameLook(page: Page, text = TITLE) {
  const card = toast(page, text)
  await expect(card).toHaveCSS('background-color', 'rgb(11, 20, 38)')
  await expect(card).toHaveCSS('color', 'rgb(255, 255, 255)')
  await expect(card).toHaveCSS('border-top-width', '0px')
  await expect(card.getByRole('button', { name: '알림 닫기' })).toBeVisible()
  await expect(page.locator('.animate-timer-shrink, .animate-toast-glow')).toHaveCount(0)
}

async function expectBottomCentre(page: Page, text = TITLE) {
  const box = await settled(page, text)
  const view = page.viewportSize()!
  const width = await layoutWidth(page)
  // 모바일은 AI 도우미 버튼(오른쪽 5rem)을 비운 자리의 가운데이고 하단 탭바 위다
  const isMobile = width < 768
  const centre = isMobile ? (16 + width - 80) / 2 : width / 2
  expect(Math.abs(box.x + box.width / 2 - centre)).toBeLessThanOrEqual(1)
  expect(Math.abs(view.height - (box.y + box.height) - (isMobile ? 80 : 40))).toBeLessThanOrEqual(1)
}

test('안내 토스트는 어두운 알약 모양으로 아래 가운데에 뜬다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  for (const placement of ['default', 'content']) {
    await show(page, { placement, description: '설명 한 줄', action: { label: '다시 시도' } })
    await expectSameLook(page)
    await expectBottomCentre(page)
    await expect(toast(page).getByRole('button', { name: '다시 시도' })).toBeVisible()
  }
})

test('새 알림은 같은 모양으로 상단바 아래, 본문 오른쪽 끝에 맞춰 뜬다', async ({
  page,
  isMobile,
}) => {
  await login(page)
  await openScreen(page, '/postings')
  for (const width of isMobile ? [page.viewportSize()!.width] : [1280, 1920]) {
    await page.setViewportSize({ width, height: 900 })
    await show(page, { placement: 'top-right', to: '/schedules' })
    const box = await settled(page)
    await expectSameLook(page)
    await expect(toast(page)).toContainText('새 알림')
    const edge = await page.evaluate(() => {
      const main = document.getElementById('main')!
      return {
        right: main.getBoundingClientRect().right - parseFloat(getComputedStyle(main).paddingRight),
        header: document.querySelector('header')!.getBoundingClientRect().bottom,
      }
    })
    expect(Math.abs(box.x + box.width - edge.right)).toBeLessThanOrEqual(1)
    expect(box.y).toBeGreaterThanOrEqual(edge.header)
    expect(box.y - edge.header).toBeLessThanOrEqual(16)
    expect(box.x).toBeGreaterThanOrEqual(0)
    await toast(page).getByRole('button', { name: '알림 닫기' }).click()
    await expect(toast(page)).toHaveCount(0)
  }
})

test('모든 토스트는 5초 뒤 사라지고, 마우스나 초점이 있는 동안은 남는다', async ({ page }) => {
  await page.clock.install()
  await loginAs(page, '/community')
  await openScreen(page, '/community')
  for (const placement of ['default', 'top-right']) {
    await show(page, { placement })
    await page.clock.runFor(4800)
    await expect(toast(page)).toBeVisible()
    await page.clock.runFor(1500)
    await expect(toast(page)).toHaveCount(0)

    await show(page, { placement })
    await page.clock.runFor(1000)
    await toast(page).hover()
    await page.clock.runFor(20_000)
    await expect(toast(page)).toBeVisible()
    await page.mouse.move(1, 400)
    await toast(page).getByRole('button', { name: '알림 닫기' }).focus()
    await page.clock.runFor(20_000)
    await expect(toast(page)).toBeVisible()
    await toast(page)
      .getByRole('button', { name: '알림 닫기' })
      .evaluate((el) => (el as HTMLElement).blur())
    await page.clock.runFor(5500)
    await expect(toast(page)).toHaveCount(0)
  }
})

test('관심 공고 저장 토스트도 같은 모양이고 문구와 링크가 그대로다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  await page
    .locator('main')
    .getByRole('article')
    .first()
    .getByRole('button', { name: '관심 공고 저장' })
    .click()
  const saved = '관심 공고에 저장했어요'
  await expectSameLook(page, saved)
  await expectBottomCentre(page, saved)
  await expect(toast(page, saved)).toHaveCount(1)
  await toast(page, saved).getByRole('link', { name: '관심 공고 보기 →' }).click()
  await expect(page).not.toHaveURL(/\/postings$/)
  await expect(toast(page, saved)).toHaveCount(0)

  // 마감일 일정이 추가된 경우의 문구와 링크
  await page.evaluate(async () => {
    const at = (path: string) => import(/* @vite-ignore */ path)
    const { useToast } = await at('/src/features/notification/composables/useToast.ts')
    const { scrapToast } = await at('/src/features/posting/scrapSignal.ts')
    useToast().showToast(scrapToast({ isSaved: true, scheduleAdded: true }))
  })
  await expect(toast(page, saved)).toContainText('마감일을 내 일정에 추가했어요')
  await expectSameLook(page, saved)
  await settled(page, saved)
  await toast(page, saved).getByRole('link', { name: '일정 보기' }).click()
  await expect(page).toHaveURL(/\/schedules/)
})

test('글 스크랩 안내도 같은 토스트이고, 글을 떠나면 닫힌다', async ({ page }) => {
  await loginAs(page, '/community')
  // 글 제목 링크만 줄 안에서 넘침표로 잘린다(글쓰기·내 활동 링크와 구분)
  await page.locator('main a.truncate[href^="/community/"]').first().click()
  await page.getByRole('button', { name: /^스크랩 \d+개$/ }).click()
  const text = '글을 스크랩했어요'
  await expectSameLook(page, text)
  await expectBottomCentre(page, text)
  await expect(toast(page, text).getByRole('button', { name: '실행 취소' })).toBeVisible()
  await expect(toast(page, text).getByRole('link', { name: '스크랩한 글 보기 →' })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/community$/)
  await expect(toast(page, text)).toHaveCount(0)
})

test('목록에서 저장하고 상세로 옮긴 뒤 실행 취소를 눌러도 상세의 하트가 비워진다', async ({
  page,
}) => {
  await login(page)
  await openScreen(page, '/postings')
  const card = page.locator('main').getByRole('article').first()
  await card.getByRole('button', { name: '관심 공고 저장' }).click()
  await expect(toast(page, '관심 공고에 저장했어요')).toBeVisible()
  await card.getByRole('link').click()
  await expect(page).toHaveURL(/\/postings\/\d+$/)
  const heart = page.locator('main').getByRole('button', { name: '관심 공고 저장' })
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(toast(page, '관심 공고에서 뺐어요')).toBeVisible()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
})
