import { expect, test } from '@playwright/test'
import { login, openScreen } from './helpers'

// 실험 상세(S-14): 제목 옆 버튼은 상태에 맞는 하나뿐이고, 진행 상태 칸이 지금 단계를 보인다. 전후 비교(S-16)는 실험한 직무가 맨 위다.
test('계획한 실험을 시작하고 중단하면 버튼과 단계가 따라 바뀐다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/experiments/1')
  const main = page.locator('main')
  const current = main.locator('[aria-current="step"]')
  await expect(current).toContainText('계획')
  await expect(main.getByRole('button', { name: '수정', exact: true })).toBeVisible()

  await main.getByRole('button', { name: '시작하기' }).click()
  await expect(current).toContainText('진행 중')
  await expect(main.getByRole('link', { name: '회고 쓰고 완료하기' })).toBeVisible()
  await expect(main.getByRole('button', { name: '수정', exact: true })).toHaveCount(0)

  await main.getByRole('button', { name: '중단', exact: true }).click()
  const modal = page.getByRole('dialog')
  await modal.getByRole('textbox').fill('시간이 부족했어요')
  await modal.getByRole('button', { name: /중단/ }).click()
  await expect(current).toContainText('중단')
  await expect(main).toContainText('중단 이유: 시간이 부족했어요')
  await expect(main.getByRole('link', { name: '회고 쓰고 완료하기' })).toHaveCount(0)
})

test('전후 비교는 실험한 직무를 맨 위에 두고 표는 접어 둔다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/experiments/3/compare')
  const main = page.locator('main')
  await expect(main.getByText('데이터 분석가 · 전')).toBeVisible()
  const wide = (page.viewportSize()?.width ?? 0) >= 768
  const first = wide
    ? main.locator('tbody tr').first()
    : main.locator('ul[aria-label^="직무별"] li').first()
  await expect(first).toContainText('데이터 분석가')
  await expect(first).toContainText('+24.5')
  const table = main.locator('details table')
  await expect(table).toBeHidden()
  await main.getByText('표로 보기').click()
  await expect(table).toBeVisible()
  expect(await main.innerText()).not.toMatch(/(보기|제안으로) →/)
})
