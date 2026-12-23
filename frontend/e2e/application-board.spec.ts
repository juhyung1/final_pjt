import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'
import { openSchedules } from './scheduleHelpers'

// 지원 관리의 공고 줄: 직접 지은 일정 제목은 보이고, 공고 이름이 든 제목은 되풀이하지 않는다.
test('같은 공고의 일정이 둘이면 직접 지은 제목으로 구분된다', async ({ page }) => {
  await loginAs(page, '/postings')
  const posting = await page.evaluate(async () => {
    const { default: http } = await import('/src/api/http.ts' as string)
    const row = (await http.get('/postings/1')).data
    const date = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10)
    for (const title of ['포트폴리오 제출', '발표 준비', `${row.title} 과제`]) {
      await http.post('/schedules', { postingId: 1, type: 'ETC', title, scheduleDate: date })
    }
    return { title: row.title as string, company: row.company as string }
  })
  await openSchedules(page)
  const main = page.locator('main')
  await expect(main.getByText('포트폴리오 제출', { exact: true })).toBeVisible()
  await expect(main.getByText('발표 준비', { exact: true })).toBeVisible()
  // 지원 상태를 고르지 않은 공고도 회사 이름이 보인다.
  await expect(main.getByText(posting.company, { exact: true })).toBeVisible()
  await expect(main.getByText(`${posting.title} 과제`, { exact: true })).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})
