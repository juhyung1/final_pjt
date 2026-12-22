import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

// 화면 정리 5: 게시판 검색 범위, 실시간 공고 지역 칸, 진행 기록 그래프.

test('게시판 검색 범위를 제목으로 바꾸면 내용에만 있는 글은 빠진다', async ({ page }) => {
  await loginAs(page, '/community')
  const scope = page.getByLabel('검색 범위')
  await expect(scope).toHaveValue('title_body')
  await page.getByRole('combobox', { name: '게시글 검색' }).fill('실험')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await expect(page).toHaveURL(/keyword=/)
  await scope.selectOption({ label: '제목' })
  await expect(page).toHaveURL(/searchIn=title/)
  await expect(page.getByText('제목: "실험"')).toBeVisible()
  await scope.selectOption({ label: '제목+내용' })
  await expect(page).not.toHaveURL(/searchIn/)
})

test('실시간 공고 지역은 여러 곳을 고르고 "전국"으로 한 번에 푼다', async ({ page }, info) => {
  await loginAs(page, '/postings?tab=live')
  if (info.project.name !== 'desktop')
    await page.getByRole('button', { name: /^필터/ }).first().click()
  const filter = page.getByRole('form', { name: '실시간 공고 필터' })
  const all = filter.getByRole('button', { name: '전국' })
  await expect(all).toHaveAttribute('aria-pressed', 'true')
  for (const name of [/^서울 \d+건/, /^부산 \d+건/]) {
    await filter.getByRole('button', { name }).click()
    await expect(filter.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(all).toHaveAttribute('aria-pressed', 'false')
  await all.click()
  await expect(page).not.toHaveURL(/region=/)
  await expect(all).toHaveAttribute('aria-pressed', 'true')
})

test('진행 기록은 가장 최근 날짜를 고른 채 열리고, 점을 누르면 그날로 바뀐다', async ({ page }) => {
  await loginAs(page, '/analysis/progress')
  const points = page.getByRole('group', { name: '진행 그래프' }).getByRole('button')
  await expect(points.last()).toHaveAttribute('aria-pressed', 'true')
  await points.first().click()
  await expect(points.first()).toHaveAttribute('aria-pressed', 'true')
  await expect(points.last()).toHaveAttribute('aria-pressed', 'false')
})
