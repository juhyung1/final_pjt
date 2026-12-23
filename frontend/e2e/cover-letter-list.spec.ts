import { expect, test, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'

// 자소서 저장과 목록(12/23). mock 데이터는 새로고침하면 사라져 화면 이동은 메뉴·라우터로만 한다.
const api = (page: Page, method: 'post' | 'put' | 'get', url: string, body?: unknown) =>
  page.evaluate(
    async ([m, to, payload]) => {
      const path = '/src/api/http.ts'
      return (await (await import(path)).default.request({ method: m, url: to, data: payload }))
        .data
    },
    [method, url, body] as const,
  )

async function push(page: Page, path: string) {
  await page.evaluate((to) => {
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: { config: { globalProperties: { $router: { push: (p: string) => void } } } }
    }
    root.__vue_app__.config.globalProperties.$router.push(to)
  }, path)
  await expect(page).toHaveURL((url) => url.pathname === path)
}

const COVER = '/postings/1/cover-letter'
const rows = (page: Page) => page.getByRole('list', { name: '내 자소서' }).getByRole('listitem')
const save = (page: Page) => page.getByRole('button', { name: '저장', exact: true })
const draft = (page: Page) => page.getByRole('textbox', { name: '초안 글' })
const saved = (question: string, text: string, baseVersion: number) => ({
  questions: [{ question, limit: 500, text }],
  excludedExperienceIds: [],
  finished: false,
  baseVersion,
})

test.beforeEach(async ({ page }) => {
  await login(page)
})

test('쓴 글을 저장하면 목록에 나오고, 다시 열면 이어 쓸 수 있다', async ({ page }) => {
  await openScreen(page, COVER)
  await expect(save(page)).toBeDisabled()
  await page.getByRole('textbox', { name: '문항' }).fill('지원 동기')
  const before = await draft(page).evaluate((el) => el.getBoundingClientRect().top + scrollY)
  await draft(page).fill('내가 고친 글')
  await expect(page.getByText('저장하지 않은 내용이 있어요')).toBeVisible()
  await save(page).click()
  await expect(page.getByText('자소서를 저장했어요')).toBeVisible()
  await expect(save(page)).toBeDisabled()
  expect(await draft(page).evaluate((el) => el.getBoundingClientRect().top + scrollY)).toBeCloseTo(
    before,
    0,
  )

  await push(page, '/cover-letters')
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('문항 1개 중 1개 작성')
  await expect(rows(page)).toContainText('작성 중')
  await rows(page)
    .getByRole('link', { name: /자소서 열기/ })
    .click()
  await expect(draft(page)).toHaveValue('내가 고친 글')
  await expect(page.getByRole('textbox', { name: '문항' })).toHaveValue('지원 동기')
  await expect(save(page)).toBeDisabled()
})

test('저장하지 않고 나가면 임시저장이 남고, 목록의 저장한 글은 그대로다', async ({ page }) => {
  await openScreen(page, COVER)
  await api(page, 'put', '/cover-letters/1', saved('문항', '저장한 글', 0))
  await push(page, '/cover-letters')
  await push(page, COVER)
  await expect(draft(page)).toHaveValue('저장한 글')
  await draft(page).fill('더 쓴 글')
  await expect(page.getByText('저장하지 않은 내용이 있어요')).toBeVisible()
  await push(page, '/cover-letters')
  await push(page, COVER)
  await expect(draft(page)).toHaveValue('더 쓴 글')
  const stored = (await api(page, 'get', '/cover-letters/1')) as {
    questions: { text: string }[]
  }
  expect(stored.questions[0]!.text).toBe('저장한 글')
})

test('저장을 기다리는 동안 더 쓴 글은 새로고침해도 남는다', async ({ page }) => {
  await openScreen(page, COVER)
  await page.evaluate(async () => {
    const path = '/src/api/http.ts'
    const http = (await import(path)).default
    const real = http.defaults.adapter
    http.defaults.adapter = async (config: { method: string }) => {
      if (config.method === 'put') await new Promise((resolve) => setTimeout(resolve, 1500))
      return real(config)
    }
  })
  await draft(page).fill('보낸 글')
  await save(page).click()
  await draft(page).fill('보낸 글에 더 쓴 글')
  await expect(page.getByText('자소서를 저장했어요')).toBeVisible()
  await expect(page.getByText('저장하지 않은 내용이 있어요')).toBeVisible()
  page.on('dialog', (dialog) => dialog.accept())
  await page.reload()
  await expect(draft(page)).toHaveValue('보낸 글에 더 쓴 글')
})

test('다른 기기에서 먼저 저장했으면 덮어쓰기 전에 묻는다', async ({ page }) => {
  await openScreen(page, COVER)
  await draft(page).fill('이 기기의 글')
  await api(page, 'put', '/cover-letters/1', saved('', '다른 기기의 글', 0))
  await save(page).click()
  const confirm = page.getByRole('alertdialog').or(page.getByRole('dialog'))
  await expect(confirm).toContainText('먼저 저장한 글이 있어요')
  await confirm.getByRole('button', { name: '취소' }).click()
  const text = async () =>
    ((await api(page, 'get', '/cover-letters/1')) as { questions: { text: string }[] })
      .questions[0]!.text
  expect(await text()).toBe('다른 기기의 글')
  await save(page).click()
  await confirm.getByRole('button', { name: '지금 글로 바꾸기' }).click()
  await expect(confirm).toHaveCount(0)
  expect(await text()).toBe('이 기기의 글')
})

test('저장하지 않은 AI 초안도 목록에 나오고, 삭제하면 AI 초안으로 남는다', async ({ page }) => {
  await openScreen(page, '/cover-letters')
  await expect(page.getByText('아직 쓴 자소서가 없어요')).toBeVisible()
  await api(page, 'post', '/ai-jobs', {
    feature: 'COVER_DRAFT',
    postingId: 1,
    questions: [{ question: '지원 동기', limit: 500 }],
  })
  await page.waitForTimeout(4200)
  await push(page, '/postings')
  await push(page, '/cover-letters')
  await expect(rows(page)).toContainText('AI 초안')
  await expect(rows(page).getByRole('button', { name: /삭제/ })).toHaveCount(0)
  await rows(page)
    .getByRole('link', { name: /자소서 열기/ })
    .click()
  await expect(page).toHaveURL(/cover-letter\?aiJobId=\d+/)
  await expect(draft(page)).not.toHaveValue('')

  await save(page).click()
  await expect(page.getByText('자소서를 저장했어요')).toBeVisible()
  await push(page, '/cover-letters')
  await expect(rows(page)).toContainText('작성 중')
  await rows(page).getByRole('button', { name: /삭제/ }).click()
  await page.getByRole('button', { name: '삭제', exact: true }).last().click()
  await expect(rows(page)).toContainText('AI 초안')
})

test('새 자소서: 관심 공고를 골라 쓰기 화면으로 간다', async ({ page }) => {
  await openScreen(page, '/cover-letters')
  await page.getByRole('button', { name: '새 자소서' }).click()
  await expect(page.getByText('새로 쓸 공고가 없어요', { exact: false })).toBeVisible()
  await page.keyboard.press('Escape')
  await api(page, 'post', '/scraps', { postingId: 1 })
  await page.getByRole('button', { name: '새 자소서' }).click()
  await expect(page.getByRole('button', { name: '자소서 쓰기' })).toBeDisabled()
  await page.getByLabel('어느 공고에 쓸까요?').selectOption('1')
  await page.getByRole('button', { name: '자소서 쓰기' }).click()
  await expect(page).toHaveURL((url) => url.pathname === COVER)
})

const question = (page: Page) => page.getByRole('textbox', { name: '문항' })
const tab = (page: Page, n: number) =>
  page.getByRole('button', { name: new RegExp(`^문항 ${n}( ·|$)`) })
const side = (page: Page) => page.getByRole('region', { name: '첨삭', exact: true })
/** 근거 부족은 오른쪽 칸의 둘째 탭 "짚은 문장"에 있다 */
const openMarks = (page: Page) =>
  side(page)
    .getByRole('button', { name: /^짚은 문장/ })
    .click()

test('문항은 따로 본다: 다른 문항이 비어 있어도 초안·첨삭을 받고, 그동안 다른 문항을 쓴다', async ({
  page,
}) => {
  await openScreen(page, COVER)
  await question(page).fill('지원 동기')
  await page.getByRole('button', { name: '문항 추가' }).click()
  await tab(page, 1).click()
  await page.getByRole('button', { name: '초안 만들기' }).click()
  await expect(tab(page, 1)).toContainText('AI 작업 중')

  await tab(page, 2).click()
  await draft(page).fill('둘째 문항에 직접 쓴 글')
  await expect(tab(page, 1)).not.toContainText('AI 작업 중', { timeout: 10_000 })
  await expect(draft(page)).toHaveValue('둘째 문항에 직접 쓴 글')
  await page.getByRole('button', { name: '초안 만들기' }).click()
  await expect(page.getByText('문항 2의 질문을 입력해 주세요.').first()).toBeVisible()

  await tab(page, 1).click()
  await expect(draft(page)).toHaveValue(/가짜 예시/)
  await expect(page.getByText('문항 2의 질문을 입력해 주세요.')).toHaveCount(0)
  await page.getByRole('button', { name: '첨삭 받기' }).click()
  await expect(side(page)).toContainText('보완 질문', { timeout: 10_000 })
  await openMarks(page)
  await expect(side(page)).toContainText('근거 부족')

  // 둘째 문항을 고쳐도 첫 문항의 첨삭은 남는다
  await tab(page, 2).click()
  await expect(side(page)).not.toContainText('근거 부족')
  await draft(page).fill('다시 고친 둘째 글')
  await tab(page, 1).click()
  await openMarks(page)
  await expect(side(page)).toContainText('근거 부족')
})

test('예전에 여러 문항을 묶어 만든 AI 초안을 열면 문항마다 나눠 보여 준다', async ({ page }) => {
  await openScreen(page, '/cover-letters')
  const job = (await api(page, 'post', '/ai-jobs', {
    feature: 'COVER_DRAFT',
    postingId: 1,
    questions: [
      { question: '첫 질문', limit: 500 },
      { question: '둘째 질문', limit: 700 },
    ],
  })) as { id: number }
  await page.waitForTimeout(4200)
  await push(page, '/postings')
  await push(page, '/cover-letters')
  await rows(page)
    .getByRole('link', { name: /자소서 열기/ })
    .click()
  await expect(page).toHaveURL(new RegExp(`aiJobId=${job.id}`))
  await expect(question(page)).toHaveValue('첫 질문')
  await tab(page, 2).click()
  await expect(question(page)).toHaveValue('둘째 질문')
  await expect(draft(page)).toHaveValue(/가짜 예시/)
})

test('좁은 화면은 글과 오른쪽 칸이 위아래로 꽉 차고, PC 에서는 나란히 놓인다', async ({
  page,
  isMobile,
}) => {
  await openScreen(page, COVER)
  const sizes = async () => {
    const a = await page.getByRole('region', { name: '초안', exact: true }).boundingBox()
    const b = await side(page).boundingBox()
    if (!a || !b) throw new Error('상자를 찾지 못했어요')
    return { a, b }
  }
  for (const width of isMobile ? [page.viewportSize()?.width ?? 390] : [768, 1000]) {
    await page.setViewportSize({ width, height: 900 })
    const { a, b } = await sizes()
    expect(b.width).toBeCloseTo(a.width, 0)
    expect(b.y).toBeGreaterThan(a.y + a.height)
  }
  if (isMobile) return
  await page.setViewportSize({ width: 1280, height: 900 })
  const { a, b } = await sizes()
  expect(b.y).toBeCloseTo(a.y, 0)
  expect(b.x).toBeGreaterThan(a.x + a.width)
})

const rewriteBody = {
  feature: 'COVER_REWRITE',
  postingId: 1,
  questions: [
    {
      question: '지원 동기',
      limit: 500,
      text: '주문 조회를 고쳤어요.',
      answers: [{ key: 'RESULT', question: '결과는요?', answer: '3초에서 1초로 줄었어요.' }],
    },
  ],
}

test('저장하지 않은 다시 쓴 글도 목록에 나오고, 열면 그 글이 채워진다', async ({ page }) => {
  await openScreen(page, '/cover-letters')
  await api(page, 'post', '/ai-jobs', rewriteBody)
  await page.waitForTimeout(4200)
  await push(page, '/postings')
  await push(page, '/cover-letters')
  await expect(rows(page)).toContainText('AI 다시 쓰기')
  await rows(page)
    .getByRole('link', { name: /자소서 열기/ })
    .click()
  await expect(draft(page)).toHaveValue(/3초에서 1초로 줄었어요/)
})

test('실패한 다시 쓰기를 알림으로 열면 이유가 보이고 다시 시도할 수 있다', async ({ page }) => {
  await openScreen(page, '/cover-letters')
  const job = (await api(page, 'post', '/ai-jobs', { ...rewriteBody, fail: true })) as {
    id: number
  }
  await page.waitForTimeout(4200)
  await page.evaluate((to) => {
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: { config: { globalProperties: { $router: { push: (p: string) => void } } } }
    }
    root.__vue_app__.config.globalProperties.$router.push(to)
  }, `${COVER}?aiJobId=${job.id}&tab=rewrite`)
  await expect(side(page)).toContainText('다시 쓰기가 안 돼도 쓴 글과 답은 그대로 남아 있어요.')
  await side(page).getByRole('button', { name: '다시 시도' }).click()
  await expect(draft(page)).toHaveValue(/3초에서 1초로 줄었어요/, { timeout: 15_000 })
  await expect(side(page)).not.toContainText('다시 쓰기가 안 돼도')
})
