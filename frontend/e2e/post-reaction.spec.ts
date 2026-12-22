import { expect, test } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

test('글 반응은 숫자만 색이 있고, 스크랩하면 되돌릴 수 있는 알림이 뜬다', async ({ page }) => {
  await loginAs(page, '/community')
  // 글 제목 링크만 줄 안에서 넘침표로 잘린다(글쓰기·내 활동 링크와 구분)
  await page.locator('main a.truncate[href^="/community/"]').first().click()
  const like = page.getByRole('button', { name: /^좋아요 \d+개$/ })
  const scrap = page.getByRole('button', { name: /^스크랩 \d+개$/ })
  await expect(like.locator('span')).toHaveCSS('color', 'rgb(229, 38, 62)')
  await expect(scrap.locator('span')).toHaveCSS('color', 'rgb(161, 98, 7)')
  await expect(like).toHaveCSS('color', await scrap.evaluate((el) => getComputedStyle(el).color))

  const before = Number(await scrap.innerText())
  await scrap.click()
  await expect(scrap).toHaveText(String(before + 1))
  await expect(page.getByText('글을 스크랩했어요')).toBeVisible()
  await page.getByRole('button', { name: '실행 취소' }).click()
  await expect(scrap).toHaveText(String(before))
  await expect(scrap).toHaveAttribute('aria-pressed', 'false')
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
    .click({ timeout: 2500 })
    .catch(() => {})
  await page.getByRole('link', { name: /e2e 일정/ }).click()
  await expect(page).toHaveURL(/\/schedules$/)
  await page.goBack()
  await page.getByRole('link', { name: 'PDF 받으러 가기' }).click()
  await expect(page).toHaveURL(/\/cards$/)
})

test('저장 알림은 좁은 화면에서도 화면 밖으로 나가지 않는다', async ({ page }) => {
  await loginAs(page, '/postings')
  await page.getByRole('button', { name: '관심 공고 저장' }).first().click()
  const notice = page.getByRole('status').filter({ hasText: '관심 공고에 저장했어요' })
  await expect(notice).toBeVisible()
  await expect.poll(async () => (await notice.boundingBox())!.x).toBeGreaterThanOrEqual(0)
})
