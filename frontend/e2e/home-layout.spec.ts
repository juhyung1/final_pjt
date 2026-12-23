import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs, openScreen } from './helpers'

// 홈 배치(12/24): 경험 기록/직무 분석 · 지원 현황과 관심 공고/일정 · 실험/최근 기록/희망 카드.
// mock 기록은 그 페이지 안에만 남아, 데이터를 만든 뒤에는 새로고침 없이 홈으로 간다.

async function seed(page: Page) {
  await page.evaluate(async () => {
    const src = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => name.includes('/src/api/http.ts'))
      .pop()
    if (!src) throw new Error('http.ts 를 찾지 못했어요')
    const { default: http } = await import(src)
    await http.put('/users/me/interest-roles', { jobRoleIds: [1, 2] })
    await http.post('/analyses', { periodStart: '2026-01-01', periodEnd: '2027-12-31' })
    const { data } = await http.get('/postings')
    const ids = data.content.slice(0, 3).map((p: { id: number }) => p.id)
    for (const postingId of ids) await http.post('/scraps', { postingId })
    await http.put(`/postings/${ids[0]}/application`, { status: 'APPLIED', memo: '' })
    await http.put(`/postings/${ids[1]}/application`, { status: 'INTERVIEW', memo: '' })
  })
}

test('홈은 지원 단계별 개수, 참여 중인 챌린지, 관심 직무 점수를 보인다', async ({ page }) => {
  await loginAs(page, '/postings')
  await seed(page)
  await page
    .getByRole('link', { name: /fitroute|홈/i })
    .first()
    .click()
  await expect(page).toHaveURL((url) => url.pathname === '/')
  await page
    .getByRole('button', { name: '건너뛰기' })
    .click({ timeout: 3000 })
    .catch(() => {})

  const steps = page.getByTestId('home-application-steps')
  await expect(steps.getByRole('link')).toHaveText([
    /0\s*지원 예정/,
    /1\s*지원함/,
    /1\s*면접/,
    /0\s*합격/,
    /0\s*불합격/,
  ])
  await expect(page.getByTestId('home-challenge')).toContainText('/ 3회')
  await expect(
    page.getByRole('list', { name: '내 관심 직무 점수' }).getByRole('listitem'),
  ).toHaveCount(2)
  await expectNoHorizontalOverflow(page)

  await steps.getByRole('link', { name: '면접' }).click()
  await expect(page).toHaveURL(/\/schedules\?status=INTERVIEW/)
})

test('지원 상태가 없으면 개수 줄 없이 관심 공고 안내만 보인다', async ({ page }) => {
  await loginAs(page, '/postings')
  await openScreen(page, '/')
  await expect(page.getByRole('heading', { name: '지원 현황과 관심 공고' })).toBeVisible()
  await expect(page.getByText('저장한 관심 공고가 없어요.')).toBeVisible()
  await expect(page.getByTestId('home-application-steps')).toHaveCount(0)
  await expect(page.getByRole('list', { name: '내 관심 직무 점수' })).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})
