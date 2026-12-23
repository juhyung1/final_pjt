import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'
import { openSchedules } from './scheduleHelpers'

// 저장·불러오기·로그아웃이 실패하거나 버튼을 겹쳐 눌렀을 때의 화면을 본다.

/** 이 요청을 끊긴 연결처럼 실패시킨다. allow 를 부르면 다시 된다. */
async function failRequests(page: Page, method: string, url: string) {
  await page.evaluate(
    async ({ method, url }) => {
      const { default: http } = await import('/src/api/http.ts' as string)
      const send = http.defaults.adapter
      let failing = true
      document.addEventListener('e2e-allow', () => (failing = false), { once: true })
      http.defaults.adapter = async (config: { method?: string; url?: string }) => {
        if (failing && config.method === method && config.url === url)
          throw Object.assign(new Error('Network Error'), { isAxiosError: true, config })
        return send(config)
      }
    },
    { method, url },
  )
}
const allow = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event('e2e-allow')))

/** 폼이 화면에서 사라질 때까지 계속 제출하고, 그동안 url 로 보낸 POST 수를 돌려준다. */
async function submitUntilGone(page: Page, formSelector: string, url: string) {
  return page.evaluate(
    async ({ formSelector, url }) => {
      const { default: http } = await import('/src/api/http.ts' as string)
      const send = http.defaults.adapter
      let sent = 0
      http.defaults.adapter = (config: { method?: string; url?: string }) => {
        if (config.method === 'post' && config.url === url) sent++
        return send(config)
      }
      const form = document.querySelector<HTMLFormElement>(formSelector)!
      const until = Date.now() + 10_000
      while (form.isConnected && Date.now() < until) {
        form.requestSubmit()
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
      http.defaults.adapter = send
      return { sent, gone: !form.isConnected }
    },
    { formSelector, url },
  )
}

test('일정 추가를 거듭 눌러도 하나만 만든다', async ({ page }) => {
  await loginAs(page, '/schedules')
  await page.getByRole('button', { name: '일정 추가' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(/^종류/).selectOption({ index: 1 })
  await dialog.getByLabel(/^제목/).fill('겹쳐 누른 일정')
  expect(await submitUntilGone(page, '#schedule-form', '/schedules')).toEqual({
    sent: 1,
    gone: true,
  })
})

test('글 등록을 거듭 눌러도 하나만 올린다', async ({ page }) => {
  await loginAs(page, '/community/new')
  await page.getByLabel(/^제목/).fill('겹쳐 누른 글')
  await page.getByLabel(/^본문/).fill('본문')
  expect(await submitUntilGone(page, 'main form', '/posts')).toEqual({ sent: 1, gone: true })
  await expect(page).toHaveURL(/\/community\/\d+$/)
})

test('일정을 못 불러오면 목록에 오류와 다시 시도를 보인다', async ({ page }) => {
  await loginAs(page, '/postings')
  await failRequests(page, 'get', '/schedules')
  await openSchedules(page)
  const main = page.locator('main')
  await expect(main.getByRole('button', { name: '다시 시도' })).toHaveCount(1)
  await main.getByRole('button', { name: '지난 일정 보기' }).click()
  await expect(main.getByRole('button', { name: '지난 일정 접기' })).toBeVisible()
  // 둘 다 못 받아도 오류는 지난 일정 버튼 아래에 하나만 보이고, 지난 일정이 없다고 하지 않는다
  const toggleBox = await main.getByRole('button', { name: '지난 일정 접기' }).boundingBox()
  const retryBox = await main.getByRole('button', { name: '다시 시도' }).boundingBox()
  expect(retryBox!.y).toBeGreaterThan(toggleBox!.y)
  await expect(main.getByText('최근 90일에는 지난 일정이 없어요.')).toHaveCount(0)
  await expect(main.getByRole('button', { name: '다시 시도' })).toHaveCount(1)

  await allow(page)
  await main.getByRole('button', { name: '다시 시도' }).click()
  await expect(main.getByRole('button', { name: '다시 시도' })).toHaveCount(0)
  await expect(main.getByRole('list', { name: '지난 일정' })).toBeVisible()
})

test('지난 일정만 못 불러오면 그 자리에 오류와 다시 시도를 보인다', async ({ page }) => {
  await loginAs(page, '/schedules')
  const main = page.locator('main')
  await expect(main.getByRole('button', { name: '지난 일정 보기' })).toBeVisible()
  await failRequests(page, 'get', '/schedules')
  await main.getByRole('button', { name: '지난 일정 보기' }).click()
  await expect(main.getByRole('button', { name: '다시 시도' })).toHaveCount(1)
  await allow(page)
  await main.getByRole('button', { name: '다시 시도' }).click()
  await expect(main.getByRole('list', { name: '지난 일정' })).toBeVisible()
})

test('경험의 한 일은 5,000자까지고, 나갈 때 임시저장됐다고 알린다', async ({ page }) => {
  await loginAs(page, '/experiences/new')
  const task = page.getByLabel(/^한 일/)
  await task.fill('가'.repeat(5001))
  await task.blur()
  await expect(page.getByText('한 일은 5,000자까지 적을 수 있어요.')).toBeVisible()
  await task.fill('가'.repeat(5000))
  await expect(page.getByText('한 일은 5,000자까지 적을 수 있어요.')).toHaveCount(0)
  await page.getByRole('button', { name: '취소' }).click()
  await expect(page.getByRole('dialog')).toContainText('작성 중인 내용이 임시저장돼 있어요.')
})

test('로그아웃에 실패하면 로그인된 채로 알리고 다시 시도할 수 있다', async ({ page }) => {
  await loginAs(page, '/settings?tab=account')
  await failRequests(page, 'post', '/auth/logout')
  await page.locator('main').getByRole('button', { name: '로그아웃' }).click()
  await expect(page.getByText('로그아웃하지 못했어요')).toBeVisible()
  await expect(page).toHaveURL(/\/settings\?tab=account$/)
  await allow(page)
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(page).toHaveURL(/\/login/)
})

test('로그인에 10번 실패하면 잠시 뒤에 하라고 알린다', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('이메일 또는 아이디').fill('limit-user')
  const password = page.locator('input[autocomplete="current-password"]')
  await page.evaluate(async () => {
    const { default: http } = await import('/src/api/http.ts' as string)
    for (let i = 0; i < 10; i++)
      await http.post('/auth/login', { loginId: 'limit-user', password: 'wrong' }).catch(() => {})
  })
  await password.fill('e2e-mock-pass')
  await password.press('Enter')
  await expect(page.getByText('로그인을 여러 번 실패했어요.')).toBeVisible()
})

test('관심 공고 2쪽에서 뒤로 가면 1쪽이 나온다', async ({ page }) => {
  await loginAs(page, '/postings')
  // mock 의 관심 공고는 몇 건뿐이라, 첫 항목을 25건으로 늘려 두 쪽을 만든다
  await page.evaluate(async () => {
    const { default: http } = await import('/src/api/http.ts' as string)
    const send = http.defaults.adapter
    http.defaults.adapter = async (config: { url?: string; params?: { page?: number } }) => {
      const response = await send(config)
      if (config.url !== '/saved-postings') return response
      const current = Number(config.params?.page ?? 0)
      const rows = Array.from({ length: 25 }, (_, i) => ({
        id: i + 1,
        postingId: i + 1,
        livePostingId: null,
        title: `관심 공고 ${i + 1}번`,
        company: '회사',
        expiresAt: null,
        expired: false,
        reason: '',
        note: null,
        savedAt: '2026-12-20T10:00:00',
      }))
      const content = rows.slice(current * 20, (current + 1) * 20)
      return { ...response, data: { ...response.data, content, totalElements: rows.length } }
    }
    // 새로고침하면 위 응답이 사라지므로 화면 안에서 옮긴다
    history.pushState({}, '', '/scraps')
    dispatchEvent(new PopStateEvent('popstate', { state: null }))
  })
  await expect(page.getByRole('link', { name: '회사 · 관심 공고 1번', exact: true })).toBeVisible()
  await page
    .getByRole('navigation', { name: '페이지 이동' })
    .getByText('2', { exact: true })
    .click()
  await expect(page).toHaveURL(/\/scraps\?page=1$/)
  await expect(page.getByRole('link', { name: '회사 · 관심 공고 21번', exact: true })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/scraps$/)
  await expect(page.getByRole('link', { name: '회사 · 관심 공고 1번', exact: true })).toBeVisible()
})
