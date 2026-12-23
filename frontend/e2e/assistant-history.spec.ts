import { expect, test, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'

// 챗봇의 지난 대화와 '새 대화'. mock 은 ASSISTANT 작업을 sessionStorage 에 두어 새로고침해도 남고,
// 운영자 스위치는 새로고침하면 꺼지므로 다시 켠다.

const launcher = (page: Page) => page.getByRole('button', { name: 'AI 도우미 열기' })
const panel = (page: Page) => page.getByRole('dialog', { name: 'Fitroute AI 도우미' })
const log = (page: Page) => panel(page).locator('[aria-live=polite]')
const said = (page: Page, text: string) => log(page).getByText(text, { exact: true })
const more = (page: Page) => panel(page).getByRole('button', { name: '이전 대화 더 보기' })
const newChat = (page: Page) => panel(page).getByRole('button', { name: '새 대화' })
const divider = (page: Page) => said(page, '여기부터 새 대화')
const REPLY = /테스트용 답변이에요/

/** 로그인 상태에서 화면을 새로 읽고 챗봇을 켠 뒤 패널을 연다 */
async function reopen(page: Page) {
  await openScreen(page, '/admin/settings')
  await page.getByRole('switch').click()
  await expect(page.getByRole('switch')).toBeChecked()
  await launcher(page).click()
  await expect(page.getByLabel('질문 입력')).toBeEnabled()
}

async function openAssistant(page: Page) {
  await login(page)
  await reopen(page)
}

/** 화면에서 묻지 않고 mock 에 지난 질문을 만든다(완료까지 4초). 접수하려면 챗봇이 켜져 있어야 한다. */
async function seed(page: Page, count: number) {
  await login(page)
  await openScreen(page, '/admin/settings')
  await page.getByRole('switch').click()
  await expect(page.getByRole('switch')).toBeChecked()
  await page.evaluate(async (total) => {
    const { default: http } = await import('/src/api/http.ts' as string)
    for (let i = 1; i <= total; i++) {
      await http.post('/ai-jobs', { feature: 'ASSISTANT', question: `지난 질문 ${i}` })
    }
  }, count)
  await page.waitForTimeout(4200)
}

async function ask(page: Page, question: string) {
  await page.getByLabel('질문 입력').fill(question)
  await page.getByLabel('질문 입력').press('Enter')
  await expect(said(page, question)).toBeVisible()
  await expect(log(page).getByText(REPLY).last()).toBeVisible({ timeout: 15_000 })
}

test('새로고침해도 지난 대화가 다시 보인다', async ({ page }) => {
  await openAssistant(page)
  await expect(newChat(page)).toBeDisabled()
  await ask(page, '새로고침 전에 물어본 질문')
  await reopen(page)
  await expect(said(page, '새로고침 전에 물어본 질문')).toBeVisible()
  await expect(log(page).getByText(REPLY)).toHaveCount(1)
  await expect(more(page)).toHaveCount(0)
  await expect(divider(page)).toHaveCount(0)
})

test('10개가 넘으면 더 보기로 불러오고 보던 위치를 지킨다', async ({ page }) => {
  await seed(page, 12)
  await reopen(page)
  await expect(said(page, '지난 질문 12')).toBeVisible()
  await expect(said(page, '지난 질문 3')).toHaveCount(1)
  await expect(said(page, '지난 질문 2')).toHaveCount(0)
  const end = () => log(page).evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)
  await expect.poll(end).toBeLessThan(8)

  await log(page).evaluate((el) => el.scrollTo({ top: 0 }))
  const before = (await said(page, '지난 질문 3').boundingBox())!
  await more(page).click()
  await expect(said(page, '지난 질문 1')).toHaveCount(1)
  await expect(more(page)).toHaveCount(0)
  // 더 보기 줄이 없어진 높이만큼은 움직일 수 있지만 맨 아래로 튀지 않는다
  await expect
    .poll(async () => Math.abs((await said(page, '지난 질문 3').boundingBox())!.y - before.y))
    .toBeLessThan(4)
})

test('새 대화 뒤에는 새로고침해도 옛 대화가 안 보이고, 더 보기를 누르면 구분선과 함께 보인다', async ({
  page,
}) => {
  await openAssistant(page)
  await ask(page, '옛 대화 질문')
  await newChat(page).click()
  await expect(said(page, '옛 대화 질문')).toHaveCount(0)
  await expect(log(page).locator('[data-message]')).toHaveCount(1)
  await expect(newChat(page)).toBeDisabled()

  await reopen(page)
  await expect(more(page)).toBeVisible()
  await expect(said(page, '옛 대화 질문')).toHaveCount(0)
  await ask(page, '새 대화 질문')
  await more(page).click()
  await expect(said(page, '옛 대화 질문')).toBeVisible()
  await expect(divider(page)).toHaveCount(1)
  const texts = await log(page).locator('[data-message], p:has-text("여기부터")').allInnerTexts()
  const at = (word: string) => texts.findIndex((text) => text.startsWith(word))
  expect(at('옛 대화 질문')).toBeLessThan(at('여기부터 새 대화'))
  expect(at('여기부터 새 대화')).toBeLessThan(at('새 대화 질문'))
})

test('이어 물으면 이번 대화의 시작점을 보내고, 새 대화의 첫 질문에는 보내지 않는다', async ({
  page,
}) => {
  await openAssistant(page)
  await page.evaluate(async () => {
    const { default: http } = await import('/src/api/http.ts' as string)
    const sent: unknown[] = []
    Object.assign(window, { sentStarts: sent })
    http.interceptors.request.use((config: { url: string; method: string; data?: unknown }) => {
      if (config.url === '/ai-jobs' && config.method === 'post')
        sent.push((config.data as { contextAfterId?: number }).contextAfterId ?? null)
      return config
    })
  })
  const starts = () =>
    page.evaluate(() => (window as unknown as { sentStarts: unknown[] }).sentStarts)

  await ask(page, '첫 질문')
  await ask(page, '이어 묻는 질문')
  await newChat(page).click()
  await ask(page, '새 대화 질문')
  const [first, second, afterNewChat] = await starts()
  expect(first).toBeNull()
  expect(typeof second).toBe('number')
  expect(afterNewChat).toBeNull()
})

test('다른 계정에서는 지난 대화가 보이지 않는다', async ({ page }) => {
  await openAssistant(page)
  await ask(page, '운영자만 아는 질문')
  // 챗봇 스위치를 켠 채로 계정만 바꾼다(새로고침 없이)
  await page.evaluate(async () => {
    const { useAuthStore } = await import('/src/stores/auth.ts' as string)
    const auth = useAuthStore()
    await auth.logout()
    await auth.login('e2e-user', 'e2e-mock-pass')
    // 로그아웃하면 로그인 화면으로 가서 챗봇 버튼이 없다
    const { default: router } = await import('/src/router/index.ts' as string)
    await router.push('/home')
  })
  if (!(await panel(page).isVisible())) await launcher(page).click()
  await expect(page.getByLabel('질문 입력')).toBeEnabled()
  await page.waitForTimeout(800) // 이력 응답이 올 시간
  await expect(said(page, '운영자만 아는 질문')).toHaveCount(0)
  await expect(log(page).locator('[data-message]')).toHaveCount(1)
  await expect(more(page)).toHaveCount(0)
})

test('거절 답의 링크는 접지 않고 글자로 보이며 근거 줄이 없다', async ({ page }) => {
  await openAssistant(page)
  await page.getByLabel('질문 입력').fill('오늘 날씨 어때?')
  await page.getByLabel('질문 입력').press('Enter')
  await expect(log(page).getByRole('link', { name: '공고 목록', exact: true })).toBeVisible({
    timeout: 15_000,
  })
  await expect(log(page).getByRole('button', { name: /근거 \d+개/ })).toHaveCount(0)
})

test('좁은 화면에서도 머리말의 제목과 버튼이 겹치지 않는다', async ({ page }) => {
  await openAssistant(page)
  const title = (await panel(page).getByRole('heading').boundingBox())!
  const start = (await newChat(page).boundingBox())!
  const close = (await page.getByRole('button', { name: 'AI 도우미 닫기' }).boundingBox())!
  expect(title.x + title.width).toBeLessThanOrEqual(start.x)
  expect(start.x + start.width).toBeLessThanOrEqual(close.x)
  expect(start.height).toBeLessThan(24) // 한 줄
  // 제목이 말줄임되지 않는다
  const heading = panel(page).getByRole('heading')
  expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  const header = panel(page).locator('header')
  expect(await header.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('불러오기에 실패하면 대화는 두고 다시 시도 버튼을 보인다', async ({ page }) => {
  await seed(page, 1)
  await page.evaluate(async () => {
    const { default: http } = await import('/src/api/http.ts' as string)
    const adapter = http.defaults.adapter
    let isFailed = false
    http.defaults.adapter = async (config: { url: string }) => {
      if (config.url === '/assistant/history' && !isFailed) {
        isFailed = true
        throw new Error('network')
      }
      return adapter(config)
    }
  })
  await launcher(page).click()
  await expect(panel(page).getByText('이전 대화를 불러오지 못했어요.')).toBeVisible()
  await panel(page).getByRole('button', { name: '다시 시도' }).click()
  await expect(said(page, '지난 질문 1')).toBeVisible()
  await expect(panel(page).getByText('이전 대화를 불러오지 못했어요.')).toHaveCount(0)
})
