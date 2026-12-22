import { expect, test, type Page } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

// 새 경험 기록 작성 화면에서 체크아웃을 함께 남긴다(WT-07). mock 데이터는 메모리에만 있어서 저장 뒤에는 새로고침 없이 확인한다.
const TASK = 'e2e 체크아웃 함께 남기기'

const saveButton = (page: Page) => page.getByRole('button', { name: '저장하기' })
const path = (pathname: string) => (url: URL) => url.pathname === pathname && url.search === ''

async function fillExperience(page: Page) {
  await page.getByRole('combobox', { name: /^종류/ }).selectOption({ index: 1 })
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
  await expect(page.getByRole('listitem').filter({ hasText: TASK })).toHaveCount(1)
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
