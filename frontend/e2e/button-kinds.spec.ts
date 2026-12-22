import { expect, test } from '@playwright/test'
import { login, openScreen } from './helpers'

// 버튼 종류(12/22): 새로 쓰기 버튼은 어느 화면에서나 같은 모양이고 아이콘과 "+" 글자를 쓰지 않는다.
test('글쓰기·기록 작성·일정 추가·공고 등록 버튼은 모양이 같다', async ({ page }) => {
  await login(page)
  const shapes: string[] = []
  for (const [path, name] of [
    ['/experiences', '기록 작성'],
    ['/community', '글쓰기'],
    ['/schedules', '일정 추가'],
    ['/admin/postings', '공고 등록'],
  ]) {
    await openScreen(page, path)
    const button = page
      .locator('main')
      .getByRole('link', { name, exact: true })
      .or(page.locator('main').getByRole('button', { name, exact: true }))
      .first()
    await expect(button).toBeVisible()
    await expect(button.locator('svg, img')).toHaveCount(0)
    shapes.push(
      await button.evaluate((el) => {
        const s = getComputedStyle(el)
        return [s.backgroundColor, s.borderRadius, s.height, s.fontSize].join('|')
      }),
    )
  }
  expect(new Set(shapes).size).toBe(1)
  await expect(page.locator('main').getByText(/^\+\s/)).toHaveCount(0)
})
