import { expect, test, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'
import { nextRecordStep } from './recordSteps'

// 저장하지 않은 새 기록에서 지금 쓴 글로 AI 역량 추천을 받는다(WT-07). mock 이라 AI 를 부르지 않는다.
const confirmButtons = (page: Page) => page.getByRole('button', { name: / 확정$/ })

test.beforeEach(async ({ page }) => {
  await login(page)
  await openScreen(page, '/experiences/new')
  await page.getByRole('textbox', { name: /^제목/ }).fill('AI 추천 확인')
  await page.getByRole('combobox', { name: /^종류/ }).selectOption({ index: 1 })
  await page.getByLabel('한 일').fill('스프링으로 게시판 API 를 만들고 쿼리를 고쳤다')
  await page.waitForTimeout(700) // 글이 임시저장될 때까지(500ms) 기다린다
  await nextRecordStep(page, '역량')
  await page.getByRole('button', { name: 'AI 역량 추천 받기' }).click()
  await expect(confirmButtons(page).first()).toBeVisible({ timeout: 20_000 })
})

test('확정 직후 새로고침해도 태그 없는 확정 칩이 남지 않는다', async ({ page }) => {
  const count = await confirmButtons(page).count()
  await confirmButtons(page).first().click()
  await expect(confirmButtons(page)).toHaveCount(count - 1)
  await page.reload() // 폼 임시저장(500ms)보다 먼저 새로고침한다
  await nextRecordStep(page, '역량')
  await expect(page.getByRole('heading', { name: 'AI 역량 추천' })).toBeVisible()
  // 태그가 폼에 없으면 다시 확정할 수 있어야 한다
  await expect(confirmButtons(page)).toHaveCount(count)
  await confirmButtons(page).first().click()
  await expect(page.getByText('1개 확정')).toBeVisible()
})

test('추천을 받은 뒤 글을 고치면 확정할 수 없다', async ({ page }) => {
  await page.getByRole('button', { name: '이전', exact: true }).click()
  await page.getByLabel('한 일').fill('전혀 다른 일을 했다고 글을 고쳤다')
  await nextRecordStep(page, '역량')
  await expect(page.getByText('추천을 받은 뒤 기록이 고쳐졌어요')).toBeVisible()
  await expect(confirmButtons(page).first()).toBeDisabled()
})
