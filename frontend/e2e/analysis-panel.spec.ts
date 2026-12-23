import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

// 내 직무 분석(12/23 디자인 v2): 고르기 전에도 근거가 보이고, 직무를 누르면 그 직무로 바뀐다. mock 서버만 쓴다.
test('분석: 처음부터 근거가 보이고, 직무를 누르면 그 직무로 바뀐다', async ({ page }) => {
  await loginAs(page, '/analysis')
  // 로그인 직후에는 화면이 한 번 더 그려져 첫 클릭이 사라질 수 있다: 결과가 보일 때까지 다시 누른다
  const chart = page.getByRole('group', { name: '직무 4분면 차트' })
  await expect(async () => {
    if (!(await chart.isVisible()))
      await page.getByRole('button', { name: '분석하기' }).click({ timeout: 1000 })
    await expect(chart).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 40_000 })
  await expect(page.getByRole('complementary', { name: '백엔드 개발자' })).toBeVisible()
  await expect(page.getByRole('button', { name: '근거 패널 닫기' })).toHaveCount(0)

  await page
    .getByRole('list', { name: '근거가 부족한 직무' })
    .getByRole('button', { name: /프론트엔드 개발자/ })
    .click()
  await expect(page.getByRole('heading', { level: 2, name: '프론트엔드 개발자' })).toBeVisible()
  // 좁은 화면의 시트가 열려 있는 동안 뒤 화면은 스크롤되지 않고, 닫으면 풀린다
  const overflow = () => page.evaluate(() => document.body.style.overflow)
  const isSheet = (page.viewportSize()?.width ?? 0) < 1024
  await expect.poll(overflow).toBe(isSheet ? 'hidden' : '')
  await page.getByRole('button', { name: '근거 패널 닫기' }).click()
  await expect.poll(overflow).toBe('')
  await expect(page.getByRole('complementary', { name: '백엔드 개발자' })).toBeVisible()

  await page.getByRole('button', { name: '멘토에게 공유' }).click()
  await expect(page.getByRole('dialog', { name: '멘토에게 공유' })).toBeVisible()
})
