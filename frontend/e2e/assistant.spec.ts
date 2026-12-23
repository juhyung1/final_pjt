import { expect, test, type Page } from '@playwright/test'
import { login, loginAs, openScreen } from './helpers'

// 챗봇 패널(12/22 QA): 모서리로 크기 조절, 말풍선 좌우 구분, 다시 열면 최신 대화, 닫아 둔 동안의 답변 팝업.
// mock 챗봇은 서버처럼 운영자 스위치가 꺼진 채로 시작하므로 운영 설정에서 켠 뒤 그 화면에서 확인한다.

const launcher = (page: Page) => page.getByRole('button', { name: 'AI 도우미 열기' })
const panel = (page: Page) => page.getByRole('dialog', { name: 'Fitroute AI 도우미' })
const log = (page: Page) => panel(page).locator('[aria-live=polite]')
const closeButton = (page: Page) => page.getByRole('button', { name: 'AI 도우미 닫기' })
const REPLY = /테스트용 답변이에요/

async function openAssistant(page: Page) {
  await login(page)
  await openScreen(page, '/admin/settings')
  await page.getByRole('switch').click()
  await expect(page.getByRole('switch')).toBeChecked()
  await launcher(page).click()
  await expect(page.getByLabel('질문 입력')).toBeEnabled()
}

async function ask(page: Page, question: string) {
  await page.getByLabel('질문 입력').fill(question)
  await page.getByLabel('질문 입력').press('Enter')
  await expect(log(page).getByText(question, { exact: true }).first()).toBeVisible()
}

const box = async (page: Page) => (await panel(page).boundingBox())!
const distanceToEnd = (page: Page) =>
  log(page).evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)

test('답변은 왼쪽, 내 질문은 오른쪽에 붙고 다시 열면 최신 대화가 보인다', async ({ page }) => {
  await openAssistant(page)
  await ask(page, '경험 기록은 어디에서 하는지 자세히 알려 주시면 좋겠어요. 처음이라 잘 모르겠어요')
  await expect(log(page).getByText(REPLY)).toBeVisible({ timeout: 15_000 })

  const area = (await log(page).boundingBox())!
  const mine = (await log(page).locator('.self-end').first().boundingBox())!
  const reply = (await log(page).locator('[data-message].self-start').last().boundingBox())!
  const leftGap = (b: { x: number }) => b.x - area.x
  const rightGap = (b: { x: number; width: number }) => area.x + area.width - b.x - b.width
  expect(leftGap(reply)).toBeLessThan(20)
  expect(rightGap(reply)).toBeGreaterThan(40)
  expect(rightGap(mine)).toBeLessThan(36) // 안쪽 여백 16 + 스크롤바
  expect(leftGap(mine)).toBeGreaterThan(40)

  await ask(page, '두 번째 질문')
  await expect(log(page).getByText(REPLY)).toHaveCount(2, { timeout: 15_000 })
  await closeButton(page).click()
  await launcher(page).click()
  await expect.poll(() => distanceToEnd(page)).toBeLessThan(8)
  expect(await log(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
})

test('보내고 닫아도 답변을 받고, 끝나면 팝업에서 보던 화면 그대로 연다', async ({ page }) => {
  await openAssistant(page)
  await ask(page, '닫아 두고 기다리는 질문')
  await closeButton(page).click()
  await expect(panel(page)).toHaveCount(0)

  const popup = page.getByRole('status').filter({ hasText: 'AI 도우미의 답변이 도착했어요.' })
  await expect(popup).toBeVisible({ timeout: 15_000 })
  // 같은 답변의 알림 토스트가 팝업을 밀어내지 않는다(벨에는 안 읽음으로 남는다)
  await page.waitForTimeout(1500)
  await expect(popup).toBeVisible()

  await popup.getByRole('button', { name: '답변 보기' }).click()
  await expect(page).toHaveURL(/\/admin\/settings$/)
  await expect(log(page).getByText('닫아 두고 기다리는 질문', { exact: true })).toBeVisible()
  await expect(log(page).getByText(REPLY)).toBeVisible()
  await expect.poll(() => distanceToEnd(page)).toBeLessThan(8)
})

test('답변 말풍선이 보이고 근거는 한 줄로 접혀 있다가 누르면 펼쳐진다', async ({ page }) => {
  await openAssistant(page)
  await ask(page, '백엔드 개발자는 어떤 일을 하나요?')
  const toggle = log(page).getByRole('button', { name: /^근거 \d+개$/ })
  await expect(toggle).toBeVisible({ timeout: 15_000 })
  await expect(panel(page).getByText('AI 분석이 끝났어요.')).toHaveCount(0)
  const bubble = log(page).locator('[data-message].self-start').last()
  await expect(bubble).toHaveCSS('background-color', 'rgb(238, 241, 250)')
  await expect(bubble.getByRole('listitem')).toHaveCount(0)
  await toggle.click()
  await expect(bubble.getByRole('listitem').last()).toBeInViewport({ ratio: 0.9 })
  await expect(bubble.getByRole('button', { name: /^근거 \d+개 접기$/ })).toBeVisible()
})

test('추천 질문은 첫 질문 전에만 한 줄에 하나씩 세 개 보인다', async ({ page }) => {
  await openAssistant(page)
  const questions = log(page).getByRole('listitem').getByRole('button')
  await expect(questions).toHaveCount(3)
  const tops = await questions.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top))
  expect(new Set(tops).size).toBe(3)
  await questions.first().click()
  await expect(log(page).getByText(REPLY)).toBeVisible({ timeout: 15_000 })
  await expect(log(page).getByText('React를 요구하는 공고는 몇 개예요?')).toHaveCount(0)
})

test('중단하면 답변도 알림도 오지 않고, 다시 시도하면 답을 받는다', async ({ page }) => {
  await openAssistant(page)
  await ask(page, '중단할 질문')
  const stop = panel(page).getByRole('button', { name: '중단' })
  await expect(panel(page).getByRole('button', { name: '보내기' })).toHaveCount(0)
  await stop.click()
  await expect(panel(page).getByText('중단했어요.')).toBeVisible()
  await expect(page.getByLabel('질문 입력')).toBeFocused()
  await expect(panel(page).getByRole('button', { name: '보내기' })).toBeVisible()

  await page.waitForTimeout(7000) // 중단하지 않았다면 답이 왔을 시간
  await expect(log(page).getByText(REPLY)).toHaveCount(0)
  const jobs = await page.evaluate(async () => {
    const { fetchNotifications } = await import('/src/api/notifications.ts' as string)
    const { default: http } = await import('/src/api/http.ts' as string)
    const rows = (await fetchNotifications(0, 20)).content as { message: string }[]
    const { data } = await http.get('/assistant/history')
    return {
      notices: rows.filter((row) => row.message.startsWith('AI 도우미')).length,
      history: JSON.stringify(data).includes('중단할 질문'),
    }
  })
  expect(jobs).toEqual({ notices: 0, history: false })

  await panel(page).getByRole('button', { name: '다시 시도' }).click()
  await expect(log(page).getByText(REPLY)).toBeVisible({ timeout: 15_000 })
  await expect(log(page).getByText('중단할 질문', { exact: true })).toHaveCount(1)
})

test('왼쪽 위 모서리를 끌거나 방향키로 크기를 바꾸고, 다시 열어도 그 크기다', async ({
  page,
  isMobile,
}) => {
  await login(page)
  await openScreen(page, '/admin/settings')
  await launcher(page).click()
  const handle = page.getByRole('button', { name: /AI 도우미 크기 조절/ })
  if (isMobile) {
    // 모바일은 폭을 다 쓰므로 손잡이가 없다
    await expect(handle).toBeHidden()
    expect((await box(page)).width).toBe(page.viewportSize()!.width - 32)
    return
  }
  // 열릴 때 8px 올라오는 움직임이 끝난 뒤에 잰다
  await page.waitForTimeout(400)
  const before = await box(page)
  expect([before.width, before.height]).toEqual([380, 560])
  await expect(handle).toHaveCSS('cursor', 'nwse-resize')

  await page.mouse.move(before.x + 6, before.y + 6)
  await page.mouse.down()
  await page.mouse.move(before.x - 114, before.y - 74, { steps: 5 })
  await page.mouse.up()
  const after = await box(page)
  expect([after.width, after.height]).toEqual([500, 640])
  // 오른쪽 아래는 그대로 붙어 있다
  expect(after.x + after.width).toBe(before.x + before.width)
  expect(after.y + after.height).toBe(before.y + before.height)

  await handle.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowDown')
  expect((await box(page)).width).toBe(480)
  expect((await box(page)).height).toBe(620)

  await page.reload()
  await launcher(page).click()
  await page.waitForTimeout(400)
  expect((await box(page)).width).toBe(480)
  await handle.dblclick()
  expect((await box(page)).width).toBe(380)
})

// ---- 알림과 엇갈리는 때(화면 크기와 무관해 데스크톱에서만 본다). 개발 서버의 모듈을 그대로 불러 mock 을 조작한다. ----

/** 예전에 물어본 질문(다른 대화의 작업)을 하나 만든다. */
const askEarlier = (page: Page) =>
  page.evaluate(async () => {
    const { default: http } = await import('/src/api/http.ts' as string)
    const body = { feature: 'ASSISTANT', question: '예전에 물어본 질문' }
    return (await http.post('/ai-jobs', body)).data.id as number
  })

/** 벨에서 그 답의 알림을 누른 것과 같은 이동 */
const openFromBell = (page: Page, jobId: number) =>
  page.evaluate(async (id) => {
    const { default: router } = await import('/src/router/index.ts' as string)
    await router.push({ path: '/admin/settings', query: { assistantJobId: String(id) } })
  }, jobId)

test('보지 못한 답을 두고 다른 답을 열면 그 알림은 안 읽음으로 남는다', async ({ page }) => {
  await openAssistant(page)
  const olderId = await askEarlier(page)
  await ask(page, '아직 보지 못한 질문')
  await closeButton(page).click()
  await expect(page.getByRole('button', { name: '답변 보기' })).toBeVisible({ timeout: 15_000 })

  await openFromBell(page, olderId)
  await expect(log(page).getByText('예전에 물어본 질문', { exact: true })).toBeVisible()
  await closeButton(page).click()
  await launcher(page).click()
  await page.waitForTimeout(500)

  const unseen = await page.evaluate(async (id) => {
    const { fetchNotifications } = await import('/src/api/notifications.ts' as string)
    const rows = (await fetchNotifications(0, 7)).content as {
      message: string
      targetId: number
      readAt: string | null
    }[]
    return rows.filter((row) => row.message.startsWith('AI 도우미') && row.targetId !== id)
  }, olderId)
  expect(unseen.map((row) => row.readAt)).toEqual([null])
})

test('예전 답을 여는 중에 팝업에서 지금 답을 고르면 나중에 고른 답이 남는다', async ({ page }) => {
  await openAssistant(page)
  const olderId = await askEarlier(page)
  await ask(page, '나중에 고른 질문')
  await closeButton(page).click()
  const view = page.getByRole('button', { name: '답변 보기' })
  await expect(view).toBeVisible({ timeout: 15_000 })

  // 예전 답을 열기 전에 하는 켜짐 확인이 늦게 온다
  await page.evaluate(async () => {
    const { default: http } = await import('/src/api/http.ts' as string)
    const adapter = http.defaults.adapter
    http.defaults.adapter = async (config: { url: string }) => {
      if (config.url === '/assistant/config') await new Promise((done) => setTimeout(done, 1500))
      return adapter(config)
    }
  })
  await openFromBell(page, olderId)
  await view.click()
  await expect(log(page).getByText('나중에 고른 질문', { exact: true })).toBeVisible()
  await page.waitForTimeout(2500)
  await expect(log(page).getByText('나중에 고른 질문', { exact: true })).toBeVisible()
  await expect(log(page).getByText('예전에 물어본 질문', { exact: true })).toHaveCount(0)
})

test('다른 답을 연 뒤에도 실패 팝업의 "확인하기"는 실패한 작업을 연다', async ({ page }) => {
  await openAssistant(page)
  const olderId = await askEarlier(page)
  // 지금부터 만드는 작업은 서버가 실패로 끝낸다
  await page.evaluate(async (older) => {
    const { default: http } = await import('/src/api/http.ts' as string)
    const adapter = http.defaults.adapter
    http.defaults.adapter = async (config: { url: string }) => {
      const response = await adapter(config)
      const id = Number(/^\/ai-jobs\/(\d+)$/.exec(config.url)?.[1] ?? older)
      if (id === older || response.data.status !== 'SUCCEEDED') return response
      const error = { code: 'AI_JOB_FAILED', message: '서버가 실패로 끝낸 작업이에요.' }
      return { ...response, data: { ...response.data, status: 'FAILED', result: undefined, error } }
    }
  }, olderId)
  await ask(page, '실패할 질문')
  await closeButton(page).click()
  const check = page.getByRole('button', { name: '확인하기' })
  await expect(check).toBeVisible({ timeout: 15_000 })

  await openFromBell(page, olderId)
  await expect(log(page).getByText('예전에 물어본 질문', { exact: true })).toBeVisible()
  await check.click()
  await expect(panel(page).getByText('AI가 이번에는 결과를 만들지 못했어요.')).toBeVisible()
  await expect(panel(page).getByRole('button', { name: '다시 시도' })).toBeVisible()
})

test('60초가 지나기 직전에 끝나 챗봇이 결과를 못 받은 답변은 알림 토스트가 대신 알린다', async ({
  page,
}) => {
  await page.clock.install()
  await openAssistant(page)
  // 서버에서는 끝나 알림이 생겼지만 챗봇의 상태 조회에는 아직 실행 중으로 보이는 때를 만든다
  await page.evaluate(async () => {
    const { default: http } = await import('/src/api/http.ts' as string)
    const adapter = http.defaults.adapter
    http.defaults.adapter = async (config: { url: string }) => {
      const response = await adapter(config)
      if (!/^\/ai-jobs\/\d+$/.test(config.url)) return response
      return { ...response, data: { ...response.data, status: 'RUNNING', result: undefined } }
    }
  })
  await ask(page, '오래 걸리는 질문')
  await closeButton(page).click()
  await page.waitForTimeout(6500)
  // 실시간 알림(SSE)이 와서 목록을 다시 읽은 것과 같다
  await page.evaluate(async () => {
    const { announceAiJobFinished } = await import(
      '/src/features/notification/composables/useNotifications.ts' as string
    )
    announceAiJobFinished()
  })
  await page.waitForTimeout(500)
  const toast = page.getByRole('status').filter({ hasText: 'AI 도우미 답변 결과가 준비됐어요' })
  await expect(toast).toHaveCount(0)

  await page.clock.fastForward(60_000)
  await expect(toast).toBeVisible()
})

test('새 알림이 떠도 챗봇의 닫기 버튼을 덮지 않는다', async ({ page, isMobile }) => {
  // 데스크톱은 낮은 창(노트북)에서 챗봇 머리말이 알림 자리까지 올라온다
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 720 })
  await openAssistant(page)
  await page.evaluate(async () => {
    const { useToast } = await import(
      '/src/features/notification/composables/useToast.ts' as string
    )
    useToast().showToast({
      title: '저장한 공고의 마감일이 다가왔어요',
      description: '마감 전에 지원 상태를 확인해 보세요',
      to: '/schedules',
      placement: 'top-right',
    })
  })
  const alert = page.getByRole('status').filter({ hasText: '마감일이 다가왔어요' })
  await expect(alert).toBeVisible()
  await page.waitForTimeout(500) // 옆에서 들어오는 움직임이 끝난 뒤
  await closeButton(page).click({ timeout: 3_000 })
  await expect(panel(page)).toHaveCount(0)
  await expect(alert).toBeVisible()
})

test('넓은 화면에서도 열기 버튼은 글자 없이 아이콘만 보이고 이름은 말풍선으로 알린다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '넓은 화면에서만 본다')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await loginAs(page, '/experiences')
  await expect(launcher(page)).toBeVisible()
  await expect(launcher(page)).toHaveText('')
  const box = (await launcher(page).boundingBox())!
  expect([Math.round(box.width), Math.round(box.height)]).toEqual([56, 56])
  await launcher(page).hover()
  await expect(page.getByRole('tooltip', { name: 'AI 도우미 열기' })).toBeVisible()
})
