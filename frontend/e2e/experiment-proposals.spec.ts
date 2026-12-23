import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, login, openScreen } from './helpers'

// 실험 제안(12/23 디자인 v2): 기다리는 동안은 점 그림, 끝나면 "01 · 역량" 작은 글과 합친 근거를 보인다.
test('제안을 기다리는 점 그림이 결과로 바뀌고, 근거는 합쳐서 두 줄만 보인다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/experiments/proposals?jobRoleId=1')
  const main = page.locator('main')

  // 직접 정하기는 직무 고르기 줄에 있고, 직무를 들고 작성 화면으로 간다
  await expect(main.getByRole('link', { name: '직접 정하기' })).toHaveAttribute(
    'href',
    /new=1&jobRoleId=1/,
  )

  await main.getByRole('button', { name: 'AI 제안 받기' }).click()
  await expect(main.locator('[data-ai-dots]')).toBeVisible()
  await expect(main.getByRole('button', { name: '중단', exact: true })).toBeVisible()

  const first = main.locator('article').first()
  await expect(first.getByRole('heading')).toHaveText(/^01 · .+/, { timeout: 20_000 })
  await expect(main.locator('[data-ai-dots]')).toHaveCount(0)
  await expect(main.getByText('AI 분석이 끝났어요.')).toBeVisible()

  // 채운 파란 버튼은 "AI 제안 받기"에만 쓴다: 두 수락 버튼은 같은 테두리 모양이다
  const background = (name: string) =>
    first
      .getByRole('button', { name, exact: true })
      .evaluate((el) => getComputedStyle(el).backgroundColor)
  expect(await background('이대로 수락')).toBe(await background('수정해서 수락'))

  // 경험 2건은 바로 보이고(경험·체크아웃은 한 줄), 공고는 "…외 1건"을 눌러야 보인다
  const merged = first.getByRole('listitem').filter({ hasText: '주문 테이블 설계와 조인 쿼리' })
  await expect(merged).toHaveCount(1)
  await expect(merged).toContainText('· 경험, 체크아웃')
  const posting = first.locator('a[href="/postings/1"]')
  await expect(posting).not.toBeInViewport()
  await first.getByRole('button', { name: '…외 1건' }).click()
  await expect(posting).toBeInViewport()
  await expect(posting).toHaveText(/.+ · .+/)
  await expect(first.getByText('(가짜 예시 문장)')).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})

test('움직임 줄이기 설정이면 대기 점이 움직이지 않는다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await login(page)
  await openScreen(page, '/experiments/proposals?jobRoleId=1')
  await page.locator('main').getByRole('button', { name: 'AI 제안 받기' }).click()
  const dot = page.locator('main [data-ai-dots] circle').first()
  await expect(dot).toBeVisible()
  expect(await dot.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
})
