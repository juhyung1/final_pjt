import { expect, test } from '@playwright/test'
import { login, openScreen } from './helpers'
import { nextRecordStep } from './recordSteps'

// 채팅창이 아닌 AI 화면도 같은 중단(■) 버튼을 쓴다. 중단하면 결과도 완료 알림도 오지 않는다.
test('AI 역량 추천을 중단하면 결과도 알림도 오지 않고, 다시 시도하면 받는다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/experiences/new')
  await page.getByRole('textbox', { name: /^제목/ }).fill('AI 추천 확인')
  await page.getByRole('combobox', { name: /^종류/ }).selectOption({ index: 1 })
  await page.getByLabel('한 일').fill('스프링으로 게시판 API 를 만들고 쿼리를 고쳤다')
  await page.waitForTimeout(700) // 글이 임시저장될 때까지(500ms) 기다린다
  await nextRecordStep(page, '역량')
  await page.getByRole('button', { name: 'AI 역량 추천 받기' }).click()

  const main = page.locator('main')
  await main.getByRole('button', { name: '중단', exact: true }).click()
  await expect(main.getByText('중단했어요.')).toBeVisible()
  await expect(page.getByText('그만 기다리기')).toHaveCount(0)

  const confirm = page.getByRole('button', { name: / 확정$/ })
  await page.waitForTimeout(7000) // 중단하지 않았다면 결과가 왔을 시간
  await expect(confirm).toHaveCount(0)
  await expect(page.getByText(/AI .*(끝났어요|도착했어요)/)).toHaveCount(0)

  await main.getByRole('button', { name: '다시 시도' }).click()
  await expect(confirm.first()).toBeVisible({ timeout: 20_000 })
})
