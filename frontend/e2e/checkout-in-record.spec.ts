import { expect, test, type Page } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

// 새 경험 기록 작성 화면에서 체크아웃을 함께 남긴다(WT-07). mock 데이터는 메모리에만 있어서 저장 뒤에는 새로고침 없이 확인한다.
const TITLE = 'e2e 새 기록 제목'
const TASK = 'e2e 체크아웃 함께 남기기'

const saveButton = (page: Page) => page.getByRole('button', { name: '저장하기' })
const titleInput = (page: Page) => page.getByRole('textbox', { name: /^제목/ })
const path = (pathname: string) => (url: URL) => url.pathname === pathname && url.search === ''

async function fillExperience(page: Page) {
  await page.getByRole('combobox', { name: /^종류/ }).selectOption({ index: 1 })
  await titleInput(page).fill(TITLE)
  await page.getByLabel('한 일').fill(TASK)
}

const choose = (page: Page, group: string, option: string) =>
  page.getByRole('radiogroup', { name: group }).getByText(option, { exact: true }).click()

async function fillScores(page: Page) {
  await choose(page, '이 일을 어떻게 하게 됐나요?', '맡게 됐어요')
  await choose(page, '다시 하고 싶은 정도', '4')
  await choose(page, '몰입도', '3')
}

async function fillCheckout(page: Page) {
  await fillScores(page)
  await page
    .getByRole('combobox', { name: /^관련 직무/ })
    .selectOption({ label: '아직 모르겠어요' })
}

test('필수 칸을 채워야 저장되고, 경험과 체크아웃을 함께 저장해 상세로 간다', async ({ page }) => {
  await loginAs(page, '/experiences/new')
  await fillExperience(page)

  await saveButton(page).click()
  await expect(page.getByText('하게 된 계기를 골라 주세요.')).toBeVisible()
  await expect(page.getByText('다시 하고 싶은 정도를 골라 주세요.')).toBeVisible()
  await expect(page.getByText('몰입도를 골라 주세요.')).toBeVisible()
  await expect(page.getByText(/^관련 직무를 골라 주세요/)).toBeVisible()
  await expect(page.locator('input[name=checkin-reason]').first()).toBeFocused()
  await expect(page).toHaveURL(path('/experiences/new'))

  await fillCheckout(page)
  await expect(page.getByText(/다시 하고 싶은 정도 점수에는 들어가지 않아요/)).toBeVisible()
  await saveButton(page).click()

  await expect(page).toHaveURL(path('/experiences/6'))
  await expect(page.getByText('몰입 3 · 다시 하고 싶은 정도 4')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

async function failFirstCheckout(page: Page) {
  // mock 은 요청이 네트워크로 나가지 않아, 개발 서버가 주는 mock 모듈에 "첫 체크아웃 작성만 실패"를 끼워 넣는다.
  const created = 'const created = { id: nextCheckinId++'
  await page.route('**/src/api/mock/experiences.js*', async (route) => {
    const response = await route.fetch()
    const source = await response.text()
    expect(source).toContain(created)
    const failOnce = `if (!globalThis.failedOnce) { globalThis.failedOnce = true; return error(500, 'INTERNAL_ERROR', '잠시 뒤 다시 해 주세요.') }\n`
    await route.fulfill({ response, body: source.replace(created, () => failOnce + created) })
  })
}

test('체크아웃만 실패하면 다시 저장해도 경험은 하나만 만들어진다', async ({ page }) => {
  await failFirstCheckout(page)
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await fillCheckout(page)
  await saveButton(page).click()

  await expect(page.getByText('체크아웃을 저장하지 못했어요. 다시 저장해 주세요.')).toBeVisible()
  await expect(page.getByRole('link', { name: '저장한 기록 보기' })).toHaveAttribute(
    'href',
    '/experiences/6',
  )
  await expect(page).toHaveURL(path('/experiences/new'))

  // 저장한 뒤 고친 내용이 있으면 상세로 가기 전에 묻는다
  await page.getByLabel('한 일').fill(`${TASK} 고침`)
  await page.getByRole('link', { name: '저장한 기록 보기' }).click()
  await expect(page.getByText(/그 뒤에 고친 내용과 체크아웃은 저장되지 않아요/)).toBeVisible()
  await page.getByRole('button', { name: '계속 쓰기' }).click()
  await expect(page).toHaveURL(path('/experiences/new'))

  // 그 사이 고친 내용은 같은 기록에 반영된다
  await saveButton(page).click()
  await expect(page).toHaveURL(path('/experiences/6'))
  await expect(page.getByText(`${TASK} 고침`).first()).toBeVisible()

  await page.evaluate(() => {
    history.pushState({}, '', '/experiences')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('listitem').filter({ hasText: TITLE })).toHaveCount(1)
})

test('체크아웃만 실패한 뒤 고친 것이 없으면 묻지 않고 저장한 기록으로 간다', async ({ page }) => {
  await failFirstCheckout(page)
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await fillCheckout(page)
  await saveButton(page).click()
  await page.getByRole('link', { name: '저장한 기록 보기' }).click()
  await expect(page).toHaveURL(path('/experiences/6'))
})

test('실험에서 온 기록은 직무를 미리 채우고, 저장 뒤 전후 비교로 돌아간다', async ({ page }) => {
  await loginAs(page, '/experiences/new?fromExperiment=3')
  await expect(page.getByLabel('한 일')).toHaveValue(/^실험: /)
  // 실험 이름이 제목에도 들어가 있어 그대로 저장할 수 있다
  const task = await page.getByLabel('한 일').inputValue()
  await expect(titleInput(page)).toHaveValue(task.split('\n')[0]!.replace('실험: ', ''))
  await expect(page.getByRole('combobox', { name: /^관련 직무/ })).toHaveValue('3')
  await page.getByRole('combobox', { name: /^종류/ }).selectOption({ index: 1 })
  await fillScores(page)
  await saveButton(page).click()
  await expect(page).toHaveURL(path('/experiments/3/compare'))
})

test('홈 카드는 경험 기록 작성 화면으로 가고, 안내에 어느 기록인지 보인다', async ({ page }) => {
  await loginAs(page, '/experiences')
  await openScreen(page, '/')
  const notice = page.getByRole('listitem').filter({ hasText: '체크아웃이 없는 경험이 있어요' })
  await expect(notice.getByText(/^\d{2}\/\d{2} · /)).toBeVisible()
  await page.getByRole('link', { name: '경험 기록하기 →' }).click()
  await expect(page).toHaveURL(path('/experiences/new'))
})

test('새 기록은 제목을 적어야 저장된다', async ({ page }) => {
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await fillCheckout(page)
  await titleInput(page).fill('')
  await saveButton(page).click()
  await expect(page.getByText('제목을 적어 주세요.')).toBeVisible()
  await expect(titleInput(page)).toBeFocused()
  await expect(page).toHaveURL(path('/experiences/new'))
})

test('제목 없이 저장된 기록을 고칠 때는 보이는 이름이 제목 칸에 채워져 있다', async ({ page }) => {
  await loginAs(page, '/experiences')
  const first = page.locator('main').getByRole('listitem').getByRole('link').first()
  const href = (await first.getAttribute('href'))!
  // 예전처럼 제목이 빈 기록으로 바꾼다. mock 은 메모리에만 있어서 이 뒤로는 새로고침 없이 화면을 옮긴다
  await page.evaluate(async (id) => {
    const api = await import('/src/api/experiences.ts' as string)
    const record = await api.getExperience(id)
    await api.updateExperience(id, { ...record, title: '', task: '첫 줄이에요\n둘째 줄이에요' })
  }, href.split('/').pop()!)
  const heading = page.getByRole('heading', { name: '첫 줄이에요', exact: true })
  const editLink = page.getByRole('link', { name: '수정', exact: true })
  await first.click()
  await expect(heading).toBeVisible()
  await editLink.click()
  await expect(titleInput(page)).toHaveValue('첫 줄이에요')
  // 채워 두기만 한 것은 고친 것이 아니라서 묻지 않고 나간다
  await page.goBack()
  await expect(heading).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // 제목을 지우고 저장해도 빈 제목으로 남지 않는다
  await editLink.click()
  await titleInput(page).fill('')
  await saveButton(page).click()
  await expect(page.getByText('기록이 바뀌어서 다시 분석해야 해요.')).toBeVisible()
  await expect(heading).toBeVisible()
  await editLink.click()
  await expect(titleInput(page)).toHaveValue('첫 줄이에요')
})
