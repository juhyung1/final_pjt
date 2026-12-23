import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

// 공고 상세 오른쪽 칸과 글쓰기의 회고 가져오기(12/23 디자인 v2). mock 서버만 쓴다.

test('공고 상세: 요구 역량이 내 기록에 있는지 보이고, 지원 상태를 고르면 나머지 칸이 펼쳐진다', async ({
  page,
}) => {
  await loginAs(page, '/postings/1')
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await page.getByRole('tab', { name: '지원·AI 도우미' }).click()
  }
  const side = page.locator('#posting-panel-manage')
  await expect(side.getByText(/요구 역량 4개 중/)).toBeVisible()
  await expect(
    side.getByRole('list', { name: '요구 역량별 내 기록' }).getByRole('listitem'),
  ).toHaveCount(4)

  await expect(side.getByLabel(/메모/)).toHaveCount(0)
  await side.getByText('지원함', { exact: true }).click()
  await expect(side.getByLabel(/메모/)).toBeVisible()
  await expect(side.getByRole('button', { name: '저장', exact: true })).toBeVisible()
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(over).toBeLessThanOrEqual(0)
})

test('글쓰기: 회고 가져오기 창에서 넣으면 본문이 채워지고 창이 닫힌다', async ({ page }) => {
  await loginAs(page, '/community/new')
  await page.getByRole('button', { name: '회고 가져오기' }).click()
  const dialog = page.getByRole('dialog', { name: '회고 가져오기' })
  await dialog.getByRole('combobox', { name: '연결할 실험' }).selectOption({ index: 1 })
  await dialog.getByRole('button', { name: '본문에 넣기' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByLabel(/본문/)).not.toHaveValue('')
})
