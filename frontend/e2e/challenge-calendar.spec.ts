import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 챌린지 기록 달력(12/23): 한 달씩 보이고, 챌린지 기간(mock 1번: 2026-11-25 ~ 2027-01-31)이 있는 달로만 움직인다.
test('기록 달력은 이번 달부터 보이고 챌린지 기간의 달만 오간다', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-15T03:00:00Z')
  await loginAs(page, '/experiments/challenges/1')
  const table = page.locator('main table').filter({ hasText: '기록한 날 달력' })
  const title = page.getByRole('heading', { level: 3, name: /^\d{4}년 \d{1,2}월$/ })
  const previous = page.getByRole('button', { name: '이전 달', exact: true })
  const next = page.getByRole('button', { name: '다음 달', exact: true })

  await expect(title).toHaveText('2026년 12월')
  await expect(table.locator('tbody tr')).toHaveCount(5)
  await expect(table.getByText('12월 15일, 오늘, 기록 없음')).toBeAttached()
  await expect(table.getByText('12월 2일, 기록 1건, 하루로 계산')).toBeAttached()
  await expect(page.getByRole('button', { name: /전체 기간/ })).toHaveCount(0)
  await expectNoHorizontalOverflow(page)

  await next.click()
  await expect(title).toHaveText('2027년 1월')
  await expect(next).toBeDisabled()
  await next.evaluate((el: HTMLElement) => el.click())
  await expect(title).toHaveText('2027년 1월')

  await previous.click()
  await previous.click()
  await expect(title).toHaveText('2026년 11월')
  await expect(previous).toBeDisabled()
  // 기간 밖(11/24)은 흐린 숫자만 있고 읽는 글자가 없다
  await expect(table.getByText(/^11월 24일/)).toHaveCount(0)
  await expect(table.getByText(/^11월 25일/)).toBeAttached()
})

test('끝난 챌린지는 마지막 달을 보인다', async ({ page }) => {
  await page.clock.setFixedTime('2027-03-10T03:00:00Z')
  await loginAs(page, '/experiments/challenges/1')
  await expect(page.getByRole('heading', { level: 3, name: '2027년 1월' })).toBeVisible()
})

test('넓은 화면은 인증 내역을 인증하기 아래에 둬 달력 옆이 비지 않는다', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, '좁은 화면은 한 줄로 쌓는다')
  await loginAs(page, '/experiments/challenges/1')
  const list = (await page.getByRole('heading', { name: /^인증 내역/ }).boundingBox())!
  const record = (await page.getByRole('heading', { name: '기록 현황' }).boundingBox())!
  const calendar = (await page.locator('main table').boundingBox())!
  expect(list.x).toBeLessThan(record.x)
  expect(list.y).toBeLessThan(calendar.y + calendar.height)
})
