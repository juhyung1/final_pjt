import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

const RED = 'rgb(229, 38, 62)'
const YELLOW = 'rgb(255, 193, 7)'
const DARK_YELLOW = 'rgb(161, 98, 7)'

test('글 반응은 누르면 하트는 빨강, 별은 노랑으로 칠하고 취소하면 색이 빠진다', async ({
  page,
}) => {
  await loginAs(page, '/community')
  // 글 제목 링크만 줄 안에서 넘침표로 잘린다(글쓰기·내 활동 링크와 구분)
  await page.locator('main a.truncate[href^="/community/"]').first().click()
  const like = page.getByRole('button', { name: /^좋아요 \d+개$/ })
  const scrap = page.getByRole('button', { name: /^스크랩 \d+개$/ })
  // 누르기 전: 아이콘도 숫자도 버튼 글자색 그대로다
  const ink = await like.evaluate((el) => getComputedStyle(el).color)
  for (const button of [like, scrap]) {
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(button.locator('svg')).toHaveCSS('color', ink)
    await expect(button.locator('span')).toHaveCSS('color', ink)
  }

  await like.click()
  await expect(like).toHaveAttribute('aria-pressed', 'true')
  await expect(like.locator('svg')).toHaveCSS('color', RED)
  await expect(like.locator('svg path')).toHaveAttribute('fill', 'currentColor')
  await expect(like.locator('span')).toHaveCSS('color', RED)
  await like.click()
  await expect(like).toHaveAttribute('aria-pressed', 'false')
  await expect(like.locator('svg')).toHaveCSS('color', ink)

  const before = Number(await scrap.innerText())
  await scrap.click()
  await expect(scrap).toHaveText(String(before + 1))
  await expect(scrap.locator('svg')).toHaveCSS('color', YELLOW)
  await expect(scrap.locator('svg path')).toHaveAttribute('fill', 'currentColor')
  await expect(scrap.locator('span')).toHaveCSS('color', DARK_YELLOW)
  // 토스트 없이 색과 숫자로만 보이고, 다시 누르면 취소된다(12/23)
  await expect(page.getByRole('status').filter({ hasText: '스크랩' })).toHaveCount(0)
  await scrap.click()
  await expect(scrap).toHaveText(String(before))
  await expect(scrap).toHaveAttribute('aria-pressed', 'false')
  await expect(scrap.locator('svg')).toHaveCSS('color', ink)
})

test('글 목록도 내가 누른 좋아요는 빨강, 스크랩은 노랑으로 보인다', async ({ page }) => {
  await loginAs(page, '/community')
  const link = page.locator('main a.truncate[href^="/community/"]').first()
  const href = await link.getAttribute('href')
  await link.click()
  // 이미 눌러 둔 글이면 그대로 둔다
  for (const name of [/^좋아요 \d+개$/, /^스크랩 \d+개$/]) {
    const button = page.getByRole('button', { name })
    if ((await button.getAttribute('aria-pressed')) === 'false') await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
  }
  await page.goBack()
  const row = page
    .locator('main div')
    .filter({ has: page.locator(`a.truncate[href="${href}"]`) })
    .filter({ has: page.getByRole('img', { name: '스크랩한 글' }) })
    .last()
  const like = row.getByRole('img', { name: /^좋아요 \d+개, 내가 누름$/ })
  await expect(like).toHaveCSS('color', RED)
  await expect(like.locator('svg')).toHaveCSS('color', RED)
  await expect(row.getByRole('img', { name: '스크랩한 글' })).toHaveCSS('color', YELLOW)
  await expect(row.getByRole('img', { name: /^댓글/ })).not.toHaveCSS('color', RED)
})

test('홈의 다가오는 일정 줄과 직무 희망 카드는 해당 화면으로 간다', async ({ page }) => {
  await loginAs(page, '/schedules')
  // mock 회원은 일정이 없어, 이 뒤의 일정 조회에 내일 일정 하나를 넣는다
  await page.evaluate(async () => {
    const path = '/src/api/http.ts'
    const http = (await import(path)).default
    const next = http.defaults.adapter
    http.defaults.adapter = async (config: { url: string; method: string; params?: unknown }) => {
      const response = await next(config)
      if (config.method === 'get' && config.url === '/schedules') {
        const scheduleDate = new Date(Date.now() + 33 * 3_600_000).toISOString().slice(0, 10)
        response.data = { items: [{ id: 901, type: 'ETC', title: 'e2e 일정', scheduleDate }] }
      }
      return response
    }
  })
  await page.getByRole('link', { name: 'Fitroute 홈' }).click()
  await page
    .getByRole('button', { name: '건너뛰기' })
    .click({ timeout: 5000 })
    .catch(() => {})
  await page.getByRole('link', { name: /e2e 일정/ }).click()
  await expect(page).toHaveURL(/\/schedules$/)
  await page.goBack()
  await page.getByRole('link', { name: 'PDF 받으러 가기' }).click()
  await expect(page).toHaveURL(/\/cards$/)
})
