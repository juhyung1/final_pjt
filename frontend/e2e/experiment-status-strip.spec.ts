import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 내 실험의 실험 현황(12/24): 띠와 개수가 위의 상태 탭과 늘 같은 숫자를 보인다.
test('실험 현황의 개수는 상태 탭과 같고, 띠의 칸은 개수만큼 넓다', async ({ page }) => {
  await loginAs(page, '/experiments')
  const card = page.getByRole('region', { name: '실험 현황' })
  await expect(card.getByText(/^전체 \d+개$/)).toBeVisible()
  const tabs = page.getByRole('group', { name: '상태별 보기' })
  let total = 0
  for (const label of ['완료', '진행 중', '계획', '중단']) {
    const row = card.locator('dl > div').filter({ hasText: label })
    const count = Number(/(\d+)개/.exec(await row.innerText())![1])
    await expect(tabs.getByRole('button', { name: `${label} ${count}`, exact: true })).toBeVisible()
    total += count
  }
  await expect(card.getByText(`전체 ${total}개`)).toBeVisible()
  await expect(tabs.getByRole('button', { name: `전체 ${total}`, exact: true })).toBeVisible()

  // mock 은 상태마다 하나라 네 칸의 폭이 같다
  const widths = await card
    .getByTestId('status-strip')
    .locator('span')
    .evaluateAll((els) => els.map((el) => (el as HTMLElement).offsetWidth))
  expect(widths).toHaveLength(4)
  expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1)
  await expectNoHorizontalOverflow(page)
})

test('상태 탭을 고르면 띠에서 그 상태만 진하게 남는다', async ({ page }) => {
  await loginAs(page, '/experiments')
  const segments = page.getByTestId('status-strip').locator('span')
  await expect(segments).toHaveCount(4)
  await page
    .getByRole('group', { name: '상태별 보기' })
    .getByRole('button', { name: /^완료/ })
    .click()
  await expect(segments.nth(0)).toHaveCSS('opacity', '1')
  for (const i of [1, 2, 3]) await expect(segments.nth(i)).toHaveCSS('opacity', '0.3')
})

test('넓은 화면의 + 버튼은 상태 탭의 글자와 높이가 맞고 아래 선에 닿지 않는다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '좁은 화면의 + 버튼은 실험실 탭과 한 줄에 있다')
  await loginAs(page, '/experiments')
  const button = page.locator('[data-tour="experiment-actions"]')
  await expect(button).toBeVisible()
  const tabs = (await page.getByRole('group', { name: '상태별 보기' }).boundingBox())!
  const plus = (await button.boundingBox())!
  // 선은 카드 오른쪽 끝까지 이어진다
  expect(Math.abs(tabs.x + tabs.width - (plus.x + plus.width))).toBeLessThanOrEqual(1)
  expect(tabs.y + tabs.height - (plus.y + plus.height)).toBeGreaterThanOrEqual(6)
  expect(Math.abs(tabs.y + tabs.height / 2 - (plus.y + plus.height / 2))).toBeLessThanOrEqual(1.5)
})
