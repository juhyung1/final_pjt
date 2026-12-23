import { expect, test } from '@playwright/test'
import { loginAs, openScreen } from './helpers'

// 직무 상세·경험 공백(12/23 디자인 v2). mock 서버만 쓴다.

test('직무 상세: 역량별 내 경험을 펼치고, 없는 역량은 실험 제안으로 간다', async ({ page }) => {
  await loginAs(page, '/jobs/1')
  await expect(page.getByText('핵심 역량 5개 중 3개가 내 기록에 있어요')).toBeVisible()
  await expect(page.getByText('미확인')).toBeVisible()

  const row = page.getByRole('listitem').filter({ hasText: 'SQL 작성' })
  await row.getByRole('button', { name: '경험 2건' }).click()
  await expect(page.getByRole('list', { name: 'SQL 작성 경험' }).getByRole('link')).toHaveCount(2)

  await page.getByRole('button', { name: '직무 설명 더 보기' }).click()
  await expect(page.getByRole('heading', { name: '예시 작업' })).toBeVisible()

  await page
    .getByRole('listitem')
    .filter({ hasText: '버전 관리' })
    .getByRole('link', { name: '실험 제안 받기' })
    .click()
  await expect(page).toHaveURL(/\/experiments\/proposals\?.*jobRoleId=1/)
})

test('직무 상세: 비회원은 내 기록 자리에 로그인 안내를 보고, 공고 통계는 그대로 본다', async ({
  page,
}) => {
  await openScreen(page, '/jobs/1')
  await expect(page.getByRole('link', { name: '로그인하기' })).toHaveAttribute(
    'href',
    /redirect=\/jobs\/1/,
  )
  await expect(page.getByRole('heading', { name: '요구 역량 빈도' })).toBeVisible()
  await expect(page.getByText('fitroute 등록 공고 기준')).toBeVisible()
  await expect(page).toHaveURL(/\/jobs\/1$/)
})

test('경험 공백: 탭으로 나눠 보고, 공고 건수를 누르면 그 역량의 공고 목록으로 간다', async ({
  page,
}) => {
  await loginAs(page, '/jobs/1/gap')
  const list = page.getByRole('region', { name: '요구 역량' })
  await expect(list.getByRole('listitem')).toHaveCount(7)
  await list.getByRole('button', { name: '근거 있음 4' }).click()
  await expect(list.getByRole('listitem')).toHaveCount(4)
  await expect(list.getByRole('button', { name: '실험 제안 받기' })).toHaveCount(0)
  await list.getByRole('button', { name: '공백 3' }).click()
  await list.getByRole('link', { name: /공고 7건/ }).click()
  await expect(page).toHaveURL(/\/postings\?.*competencyId=/)
})
