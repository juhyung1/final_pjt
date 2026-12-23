import { expect, test } from '@playwright/test'
import { login, openScreen } from './helpers'

// 상태 표시(12/23): 색만이 아니라 모양과 글자로 상태를 구분한다(BaseStatus).
test('내 실험의 네 상태는 모양과 글자가 서로 다르다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/experiments')
  for (const [mark, label] of [
    ['todo', '계획'],
    ['active', '진행 중'],
    ['done', '완료'],
    ['stopped', '중단'],
  ]) {
    const status = page.locator('article').getByText(label, { exact: true })
    await expect(status).toBeVisible()
    await expect(page.locator(`article svg[data-mark="${mark}"] + span`)).toHaveText(label)
  }
})

test('공고 관리의 추출 상태도 같은 모양을 쓴다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/postings')
  await expect(page.locator('main svg[data-mark="done"] + span').first()).toHaveText('완료')
  await expect(page.locator('main svg[data-mark="failed"] + span').first()).toHaveText('실패')
})
