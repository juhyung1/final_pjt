import { expect, test } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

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

test('공고 상세: 넓은 화면의 오른쪽 칸은 화면 안에 고정되고, 넘치면 막대 없이 안에서 스크롤한다', async ({
  page,
}) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1024, '좁은 화면은 한 줄로 쌓는다')
  await page.setViewportSize({ width: 1440, height: 900 })
  await loginAs(page, '/postings/1')
  const side = page.locator('#posting-panel-manage')
  const draft = side.getByRole('button', { name: '자소서 초안 만들기' })
  await side.getByRole('button', { name: 'AI 도우미 받기' }).click()
  await expect(side.getByText('예상 면접 질문', { exact: true })).toBeVisible({ timeout: 15_000 })
  // 결과가 나와도 자소서 초안 버튼은 남는다
  await expect(draft).toBeVisible()

  const box = (await side.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(900)
  const bar = await side.evaluate((el) => ({
    isOver: el.scrollHeight > el.clientHeight,
    width: (el as HTMLElement).offsetWidth - el.clientWidth,
  }))
  expect(bar).toEqual({ isOver: true, width: 0 })
  await side.hover()
  await page.mouse.wheel(0, 3000)
  await expect(side.getByRole('button', { name: '다시 만들기' })).toBeInViewport()

  // 알림 주소로 들어오면 AI 도우미 카드까지 내려가 있다
  await page.setViewportSize({ width: 1440, height: 560 })
  await openScreen(page, '/postings/1?aiJobId=1')
  await expect(side.getByRole('heading', { name: 'AI 공고 도우미' })).toBeInViewport()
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

for (const path of ['/postings', '/postings?tab=live']) {
  test(`${path} 넓은 화면의 "내 관심 공고"는 내리면 상단바 아래에서 따라온다`, async ({ page }) => {
    test.skip((page.viewportSize()?.width ?? 0) < 1024, '좁은 화면은 목록 위에 쌓는다')
    await loginAs(page, path)
    const card = page.getByRole('main').getByRole('region', { name: '내 관심 공고' })
    await expect(card).toBeVisible()
    // 목록이 짧은 창에서도 내릴 자리가 생기게 창을 낮춘다
    await page.setViewportSize({ width: 1280, height: 500 })
    await expect
      .poll(() =>
        page.evaluate(() => {
          window.scrollTo({ top: 500, behavior: 'instant' })
          return window.scrollY
        }),
      )
      .toBe(500)
    const header = (await page.locator('header').first().boundingBox())!
    // 왼쪽 메뉴와 같은 높이(상단바 아래 36px)에 머문다
    await expect
      .poll(async () => Math.round((await card.boundingBox())!.y - header.y - header.height))
      .toBe(36)
  })
}
