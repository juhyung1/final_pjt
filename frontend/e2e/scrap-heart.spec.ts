import { expect, test, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'

// 관심 공고 하트(12/22 QA): 빈 하트를 누르면 바로 저장되고 빨간 하트가 된다. 목록 카드와 상세에서 같다.
// mock 데이터는 메모리에만 있어서 저장한 뒤에는 새로고침 없이 화면 안의 링크로만 이동한다.
const heartIn = (scope: ReturnType<Page['locator']> | Page) =>
  scope.getByRole('button', { name: '관심 공고 저장' })
const cards = (page: Page) => page.locator('main').getByRole('article')

/** 이 뒤의 API 응답을 바꾼다. fail 에 맞는 요청은 500, savedCopy 면 실시간 상세를 "목록에서 내려간 공고"로 준다. */
async function patchApi(page: Page, options: { fail?: string; savedCopy?: boolean }) {
  await page.evaluate(async ({ fail, savedCopy }) => {
    const path = '/src/api/http.ts'
    const http = (await import(path)).default
    const next = http.defaults.adapter
    http.defaults.adapter = async (config: { url: string; method: string }) => {
      if (fail && new RegExp(fail).test(`${config.method} ${config.url}`)) {
        const data = { code: 'INTERNAL', message: '서버 오류', fieldErrors: [], requestId: 'e2e' }
        throw Object.assign(new Error('fail'), {
          isAxiosError: true,
          config,
          response: { status: 500, data, headers: {}, config, statusText: '' },
        })
      }
      const response = await next(config)
      if (savedCopy && /^\/postings\/live\/\d+$/.test(config.url))
        response.data.fromSavedCopy = true
      return response
    }
  }, options)
}

test('목록의 하트를 누르면 상세로 가지 않고 바로 저장되고, 다시 누르면 바로 취소된다', async ({
  page,
}) => {
  await login(page)
  await openScreen(page, '/postings')
  const card = cards(page).first()
  const heart = heartIn(card)
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  const emptyColor = await heart.evaluate((el) => getComputedStyle(el).color)

  // 누르는 자리는 44px 이지만 카드 머리 줄을 늘리지 않는다
  expect((await heart.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  const row = await heart.evaluate((el) => el.parentElement!.getBoundingClientRect().height)
  expect(row).toBeLessThan(32)

  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  await expect(heart).toHaveCSS('color', 'rgb(229, 38, 62)')
  expect(emptyColor).not.toBe('rgb(229, 38, 62)')
  await expect(page).toHaveURL(/\/postings$/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('관심 공고에 저장했어요')).toBeVisible()
  // 옆의 "내 관심 공고" 개수도 바로 맞는다
  const preview = page.getByRole('heading', { name: /^내 관심 공고/ })
  await expect(preview).toHaveText('내 관심 공고1')

  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const notice = page.getByRole('status').filter({ hasText: '관심 공고에서 뺐어요' })
  await expect(notice).toBeVisible()
  await expect(notice.getByRole('link')).toHaveCount(0)
  await expect(page.getByText('관심 공고에 저장했어요')).toHaveCount(0)
  await expect(preview).toHaveText('내 관심 공고')

  // 하트가 아닌 곳은 그대로 상세로 간다
  await card.getByRole('link').click()
  await expect(page).toHaveURL(/\/postings\/\d+$/)
})

test('저장·취소 알림은 × 를 누르면 바로 닫히고, 하트를 다시 누르면 다시 뜬다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  const heart = heartIn(cards(page).first())
  const close = page.getByRole('button', { name: '관심 공고 알림 닫기' })
  for (const message of ['관심 공고에 저장했어요', '관심 공고에서 뺐어요']) {
    await heart.click()
    const notice = page.getByRole('status').filter({ hasText: message })
    await expect(notice).toBeVisible()
    // × 는 알림의 오른쪽 위에 있다
    const box = (await notice.boundingBox())!
    const x = (await close.boundingBox())!
    expect(box.x + box.width - (x.x + x.width)).toBeLessThan(12)
    expect(x.y - box.y).toBeLessThan(12)
    await close.click()
    await expect(notice).toHaveCount(0, { timeout: 2000 }) // 5초를 기다리지 않는다
  }
})

test('저장·취소 알림의 실행 취소로 되돌린다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  const heart = heartIn(cards(page).first())
  const undo = page.getByRole('button', { name: '실행 취소' })
  await heart.click()
  await expect(page.getByText('관심 공고에 저장했어요')).toBeVisible()
  await undo.click()
  await expect(page.getByText('관심 공고에서 뺐어요')).toBeVisible()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  // 되돌린 결과를 알릴 때는 버튼이 없다
  await expect(undo).toHaveCount(0)

  // 하트는 응답 전에 먼저 바뀌므로, 저장이 끝난 것은 알림으로 확인한다
  await heart.click()
  await expect(page.getByText('관심 공고에 저장했어요')).toBeVisible()
  await heart.click()
  await expect(page.getByText('관심 공고에서 뺐어요')).toBeVisible()
  await undo.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: /^내 관심 공고/ })).toHaveText('내 관심 공고1')
})

test('목록에서 저장한 하트가 상세에도 이어지고, 상세에서 취소하면 목록에서도 빈다', async ({
  page,
}) => {
  await login(page)
  await openScreen(page, '/postings')
  const card = cards(page).first()
  await heartIn(card).click()
  await expect(heartIn(card)).toHaveAttribute('aria-pressed', 'true')
  await card.getByRole('link').click()
  await expect(page).toHaveURL(/\/postings\/\d+$/)
  const heart = heartIn(page.locator('main'))
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  // 좁은 화면에서는 탭 안에 숨어 있어 역할이 아니라 글자로 찾는다
  await expect(page.locator('main h2', { hasText: /^지원 현황$/ })).toHaveCount(1)
  await expect(page.getByText('내 공고 관리')).toHaveCount(0)
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  await page
    .locator('main')
    .getByRole('link', { name: /공고 검색/ })
    .click()
  await expect(heartIn(card)).toHaveAttribute('aria-pressed', 'false')
})

test('실시간 공고의 하트는 다음 쪽에 다녀와도 그대로다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings?tab=live')
  const heart = heartIn(cards(page).first())
  const visitNextPage = async () => {
    const first = await cards(page).first().innerText()
    await page
      .getByRole('navigation', { name: '페이지 이동' })
      .getByRole('button', { name: '2', exact: true })
      .click()
    await expect(page).toHaveURL(/page=1/)
    await expect(cards(page).first()).not.toHaveText(first)
    await page.goBack()
    await expect(page).not.toHaveURL(/page=1/)
  }
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  await visitNextPage()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  // 돌아온 하트로 취소도 된다
  await heart.click()
  await expect(page.getByText('관심 공고에서 뺐어요')).toBeVisible()
  await visitNextPage()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
})

test('저장하고 바로 취소해도 늦게 온 앞 응답이 내 관심 공고를 되돌리지 않는다', async ({
  page,
}) => {
  await login(page)
  await openScreen(page, '/postings')
  // 저장 뒤 첫 목록 응답만 1.5초 늦춘다. 내용은 요청한 때의 것이다.
  await page.evaluate(async () => {
    const path = '/src/api/http.ts'
    const http = (await import(path)).default
    const next = http.defaults.adapter
    let slowed = false
    http.defaults.adapter = async (config: { url: string; method: string }) => {
      const response = await next(config)
      if (config.method === 'get' && config.url === '/saved-postings' && !slowed) {
        slowed = true
        response.data = structuredClone(response.data)
        await new Promise((resolve) => setTimeout(resolve, 1500))
        document.body.dataset.slowDone = 'yes'
      }
      return response
    }
  })
  const heart = heartIn(cards(page).first())
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('관심 공고에 저장했어요')).toBeVisible()
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('body')).toHaveAttribute('data-slow-done', 'yes')
  await page.evaluate(() => new Promise(requestAnimationFrame))
  await expect(page.getByRole('heading', { name: /^내 관심 공고/ })).toHaveText('내 관심 공고')
})

test('저장에 실패하면 빈 하트로 되돌리고 알린다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  await patchApi(page, { fail: '^post /scraps$' })
  const heart = heartIn(cards(page).first())
  await heart.click()
  await expect(
    page.getByRole('status').filter({ hasText: '관심 공고로 저장하지 못했어요' }),
  ).toBeVisible()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
})

test('채용 목록에서 내려간 공고는 되돌릴 수 없어 취소 전에 한 번 묻는다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings?tab=live')
  const card = cards(page).first()
  await heartIn(card).click()
  await expect(heartIn(card)).toHaveAttribute('aria-pressed', 'true')
  await patchApi(page, { savedCopy: true })
  await card.getByRole('link').click()
  await expect(page).toHaveURL(/\/postings\/live\/\d+$/)
  const heart = heartIn(page.locator('main'))
  await heart.click()
  const dialog = page.getByRole('dialog').or(page.getByRole('alertdialog'))
  await expect(dialog).toContainText('취소하면 다시 볼 수 없어요')
  await dialog.getByRole('button', { name: '닫기', exact: true }).last().click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  await heart.click()
  await dialog.getByRole('button', { name: '관심 공고 취소' }).click()
  await expect(heart).toHaveCount(0)
})
