import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 커뮤니티 글의 시각은 목록·상세·댓글이 같은 규칙이고, 화면을 켜 둔 동안 저절로 바뀐다. 브라우저 시계를 mock 글 시각에 맞춰 본다.
const time = (createdAt: string) => `main time[datetime="${createdAt}"]`

test('목록의 글 시각은 상대 시각이고 켜 둔 동안 저절로 바뀐다', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-30T09:05:10+09:00') })
  await loginAs(page, '/community')
  const newest = page.locator(time('2026-11-30T09:00:00')).first()
  await expect(newest).toHaveText('5분 전')
  await expect(newest).toHaveAttribute('title', '2026.11.30 09:00')
  await page.clock.runFor('03:00')
  await expect(newest).toHaveText('8분 전')
})

test('상세의 글과 댓글 시각도 켜 둔 동안 저절로 바뀐다', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-01T15:02:10+09:00') })
  await loginAs(page, '/community/3')
  const post = page.locator(time('2026-12-01T13:00:00')).first()
  const comment = page.locator(time('2026-12-01T15:00:00')).first()
  await expect(post).toHaveText('2시간 전')
  await expect(comment).toHaveText('2분 전')
  await page.clock.runFor('58:00')
  await expect(post).toHaveText('3시간 전')
  await expect(comment).toHaveText('1시간 전')
})

test('오래된 글은 연도까지 한 줄로 보이고 목록이 옆으로 넘치지 않는다', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-23T10:00:00+09:00') })
  await loginAs(page, '/community')
  const old = page.locator(time('2026-11-30T09:00:00')).first()
  await expect(old).toHaveText('2026.11.30')
  const lines = await old.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const text = range.getBoundingClientRect()
    return {
      rows: range.getClientRects().length,
      over: text.width - el.getBoundingClientRect().width,
    }
  })
  expect(lines.rows).toBe(1)
  expect(lines.over).toBeLessThanOrEqual(0.5)
  await expectNoHorizontalOverflow(page)
})

test('반응이 오른쪽에 놓이는 폭에서도 연도까지 보이는 날짜가 칸을 넘지 않는다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 900 })
  await page.clock.install({ time: new Date('2026-12-23T10:00:00+09:00') })
  await loginAs(page, '/community')
  const old = page.locator(time('2026-11-30T09:00:00')).first()
  await expect(old).toHaveText('2026.11.30')
  // 댓글 수가 날짜 오른쪽에 있어야 넓은 모양이다(좁으면 작성자 아래로 내려간다)
  const row = old.locator('xpath=ancestor::li[1]')
  const dateBox = await old.boundingBox()
  const commentBox = await row.getByRole('img', { name: /^댓글 \d+개$/ }).boundingBox()
  expect(commentBox!.x).toBeGreaterThan(dateBox!.x + dateBox!.width)
  const over = await old.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getBoundingClientRect().width - el.getBoundingClientRect().width
  })
  expect(over).toBeLessThanOrEqual(0.5)
  await page.screenshot({ path: test.info().outputPath('table.png') })
})
