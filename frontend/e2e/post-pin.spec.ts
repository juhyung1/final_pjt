import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, login } from './helpers'

// 커뮤니티 고정 글: "고정" 글자 칩 대신 압정 아이콘. 화면 낭독기에는 '고정'으로 읽힌다.
// mock 데이터는 메모리에만 있어서, 글을 쓴 뒤에는 새로고침 없이 화면 안의 링크로만 이동한다.
const TITLE = 'e2e 고정 글 공지'

test('고정 글은 목록과 상세에 압정 아이콘만 보이고 "고정"으로 읽힌다', async ({ page }) => {
  await login(page)
  await page.goto('/community/new')
  await page.locator('main').getByLabel('제목').fill(TITLE)
  await page.locator('main').getByPlaceholder('내용을 적어 주세요').fill('압정 표시를 확인하는 글')
  await page.getByText('상단에 고정하기 (운영자)').click()
  await expect(page.getByRole('checkbox', { name: '상단에 고정하기 (운영자)' })).toBeChecked()
  await page.getByRole('button', { name: '등록', exact: true }).click()

  // 상세
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
  const header = page.locator('main header').filter({ hasText: TITLE })
  const pin = header.getByRole('img', { name: '고정' })
  await expect(pin).toBeVisible()
  await expect(header.getByTitle('고정')).toHaveText('')
  await expectNoHorizontalOverflow(page)

  // 목록: 맨 위 줄. 제목 줄 높이는 고정 글이 아닌 줄과 같다
  await page
    .locator('main')
    .getByRole('link', { name: /목록|커뮤니티/ })
    .first()
    .click()
  const title = page.getByRole('link', { name: TITLE, exact: true })
  await expect(title).toBeVisible()
  const line = title.locator('..')
  await expect(line.getByRole('img', { name: '고정' })).toBeVisible()
  await expect(line).toHaveText(TITLE)
  const height = (await line.boundingBox())!.height
  expect(height).toBe((await title.boundingBox())!.height)
  await expectNoHorizontalOverflow(page)
})
