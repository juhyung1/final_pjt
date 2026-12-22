import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

// 댓글 답글(1단계)·댓글 신고·삭제된 댓글 자리 (12/21). mock 글 3 에는 멘토 댓글과 탈퇴한 회원 댓글이 있다.
const POST = '/community/3'

test.beforeEach(async ({ page }) => {
  await loginAs(page, POST)
})

const commentCard = (page: import('@playwright/test').Page) =>
  page.getByRole('region', { name: '댓글' })

test('답글을 Enter 로 쓰면 원댓글 아래 답글 목록에 붙고 개수가 는다', async ({ page }) => {
  const card = commentCard(page)
  await expect(card.getByText('테스트용 멘토 답변이에요.', { exact: false })).toBeVisible()
  const before = Number(await card.locator('h2 + *').innerText())

  await card.getByRole('button', { name: '답글' }).first().click()
  const input = card.getByRole('textbox', { name: '김멘토(테스트)님에게 답글' })
  await expect(input).toBeFocused()
  await input.fill('e2e 답글이에요')
  await input.press('Enter')

  const replies = card.getByRole('list', { name: /에 달린 답글$/ }).first()
  await expect(replies.getByText('e2e 답글이에요')).toBeVisible()
  await expect(card.locator('h2 + *')).toHaveText(String(before + 1))
})

test('남의 댓글을 신고하면 댓글용 창이 열리고, 신고 뒤에는 "신고됨"으로 바뀐다', async ({
  page,
}) => {
  const card = commentCard(page)
  await card.getByRole('button', { name: '신고' }).first().click()

  const dialog = page.getByRole('dialog', { name: '댓글을 신고할까요?' })
  await expect(dialog).toBeVisible()
  await dialog.getByText('광고·스팸').click()
  await page.keyboard.press('Enter')

  await expect(dialog).toBeHidden()
  await expect(card.getByText('신고됨')).toBeVisible()
})

test('답글이 달린 내 댓글을 지우면 "삭제된 댓글입니다"로 남고, 답글까지 지우면 사라진다', async ({
  page,
}) => {
  const card = commentCard(page)
  const newComment = card.getByRole('textbox', { name: '댓글 쓰기' })
  const count = page.getByText(/^댓글 \d+$/).first()
  await expect(card.getByRole('listitem').first()).toBeVisible()
  const before = Number((await count.innerText()).replace(/\D/g, ''))
  await newComment.fill('e2e 원댓글')
  await newComment.press('Enter')
  const root = card.locator('div', { hasText: 'e2e 원댓글' }).last()
  await expect(root).toBeVisible()

  // 내 원댓글에 답글을 단다
  const thread = card.getByRole('listitem').filter({ hasText: 'e2e 원댓글' })
  await thread.getByRole('button', { name: '답글' }).first().click()
  const replyInput = thread.getByRole('textbox', { name: /답글/ })
  await replyInput.fill('e2e 내 답글')
  await replyInput.press('Enter')
  await expect(thread.getByText('e2e 내 답글')).toBeVisible()

  // 원댓글 삭제: 확인창은 "삭제"에 초점이 있어 Enter 로 확인된다
  await thread.getByRole('button', { name: '삭제' }).first().click()
  const confirm = page.getByRole('dialog', { name: '댓글을 지울까요?' })
  await expect(confirm.getByRole('button', { name: '삭제' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(card.getByText('삭제된 댓글입니다.')).toBeVisible()
  await expect(card.getByText('e2e 원댓글')).toHaveCount(0)
  await expect(card.getByText('e2e 내 답글')).toBeVisible()
  await expect(count).toHaveText(`댓글 ${before + 1}`) // 삭제된 자리는 세지 않는다

  // 마지막 답글을 지우면 삭제된 자리도 사라진다
  const replyRow = card.getByRole('listitem').filter({ hasText: 'e2e 내 답글' }).last()
  await replyRow.getByRole('button', { name: '삭제' }).click()
  await page.keyboard.press('Enter')
  await expect(card.getByText('삭제된 댓글입니다.')).toHaveCount(0)
  await expect(card.getByText('e2e 내 답글')).toHaveCount(0)
  await expect(count).toHaveText(`댓글 ${before}`)
})
