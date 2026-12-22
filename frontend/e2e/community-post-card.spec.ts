import { expect, test, type Page } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

// 게시글 상세: 제목·글쓴이·수정/삭제·본문·좋아요/스크랩/신고가 흰 카드 한 장 안에 있고, 댓글은 그 아래 밖에 있다.
// mock 일반 회원(e2e-user)에게 3번 글은 내 글, 1번 글은 남의 글이다.
const card = (page: Page) => page.locator('main article').filter({ has: page.locator('h1') })

async function open(page: Page, id: number) {
  await loginAs(page, `/community/${id}`)
  await openScreen(page, `/community/${id}`)
  await expect(card(page)).toHaveCount(1)
}

async function expectOneCard(page: Page) {
  const post = card(page)
  await expect(post).toHaveCSS('background-color', 'rgb(255, 255, 255)')
  await expect(post.getByText('테스트용 가짜')).toBeVisible()
  await expect(post.getByRole('button', { name: /^좋아요/ })).toBeVisible()
  await expect(post.getByRole('button', { name: /스크랩/ })).toBeVisible()
  // 본문 위·아래 구분선은 둘 다 카드 안쪽 폭을 다 쓴다
  const lines = await post
    .locator(':scope > .border-t')
    .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)))
  expect(lines).toHaveLength(2)
  expect(lines[0]).toBe(lines[1])
  // 뒤로 가기는 카드 위, 댓글은 카드 아래에 따로 있다
  const back = page.locator('main').getByRole('link', { name: '커뮤니티' })
  const comments = page.locator('main').getByRole('heading', { name: /^댓글/ })
  await expect(post.getByRole('link', { name: '커뮤니티' })).toHaveCount(0)
  await expect(post.getByRole('heading', { name: /^댓글/ })).toHaveCount(0)
  const box = (await post.boundingBox())!
  expect((await back.boundingBox())!.y).toBeLessThan(box.y)
  expect((await comments.boundingBox())!.y).toBeGreaterThan(box.y + box.height)

  // 아주 긴 제목도 카드 안에서 줄바꿈된다
  await post
    .locator('h1')
    .evaluate((el) => (el.textContent = `${'긴제목'.repeat(30)} ${'a'.repeat(80)}`))
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  const title = (await post.locator('h1').boundingBox())!
  const wide = (await post.boundingBox())!
  expect(title.x).toBeGreaterThanOrEqual(wide.x)
  expect(title.x + title.width).toBeLessThanOrEqual(wide.x + wide.width)
}

test('내 글: 수정·삭제까지 카드 한 장 안에 있다', async ({ page }) => {
  await open(page, 3)
  await expect(card(page).getByRole('button', { name: '수정', exact: true })).toBeVisible()
  await expect(card(page).getByRole('button', { name: '삭제', exact: true })).toBeVisible()
  await expect(card(page).getByRole('button', { name: '신고' })).toHaveCount(0)
  await expectOneCard(page)
})

test('남의 글: 신고 버튼까지 카드 한 장 안에 있다', async ({ page }) => {
  await open(page, 1)
  await expect(card(page).getByRole('button', { name: '신고' })).toBeVisible()
  await expect(card(page).getByRole('button', { name: '수정', exact: true })).toHaveCount(0)
  await expectOneCard(page)
})
