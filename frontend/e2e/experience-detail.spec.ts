import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 경험 상세 v2(WT-07): 왼쪽 한 일·체크아웃, 오른쪽 역량·GitHub 링크·팀 공유. mock 데이터는 메모리에만 있어 새로고침 없이 옮긴다.
const moveTo = (page: Page, path: string) =>
  page.evaluate((to) => {
    history.pushState({}, '', to)
    dispatchEvent(new PopStateEvent('popstate'))
  }, path)

/** 화면이 실제로 쓰는 http 로 요청을 보낸다(mock 서버에 준비 데이터를 만든다). */
const post = (page: Page, url: string, body: object) =>
  page.evaluate(
    async ([to, data]) => {
      const source = performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((name) => name.includes('/src/api/http.ts'))
        .pop()
      const { default: http } = await import(source as string)
      await http.post(to, data)
    },
    [url, body] as const,
  )

const card = (page: Page, name: string) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name, exact: true }) })

test('0건이면 제목 한 줄만 보이고, 날짜·종류는 제목 위에 있다', async ({ page }) => {
  await loginAs(page, '/experiences/1')
  await expect(page.getByText('2026.10.30 · 프로젝트')).toBeVisible()
  await expect(card(page, '역량').getByRole('listitem')).toHaveCount(2)
  await expect(card(page, '역량').getByText('혼자 했어요')).toBeVisible()
  await expect(page.getByText('결과물 링크')).toHaveCount(0)
  await expect(page.getByText(/받은 피드백/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: '링크 추가' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
  await expect(page.getByText(/점수에 반영되지 않아요/)).toHaveCount(1)
})

test('주소를 적어 붙인 링크를 다른 기록에서 골라 붙이고, 이미 붙은 것은 고르기에서 빠진다', async ({
  page,
}) => {
  await loginAs(page, '/experiences/1')
  const github = card(page, 'GitHub 링크')
  await github.getByRole('button', { name: '링크 추가' }).click()
  await expect(github.getByText('고를 수 있는 링크가 없어요.')).toBeVisible()
  const address = github.getByLabel('GitHub 저장소 또는 PR 주소')
  await address.fill('https://example.com/a')
  await github.getByRole('button', { name: '붙이기' }).click()
  await expect(github.getByText('GitHub 저장소 또는 PR 주소만 붙일 수 있어요')).toBeVisible()
  await address.fill('https://github.com/fitroute/demo/pull/12')
  await github.getByRole('button', { name: '붙이기' }).click()
  await expect(github.getByRole('link', { name: 'fitroute/demo#12' })).toBeVisible()
  await expect(github.getByRole('button', { name: '링크 추가' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )

  await moveTo(page, '/experiences/5')
  await expect(github.getByRole('link', { name: 'fitroute/demo#12' })).toHaveCount(0)
  await github.getByRole('button', { name: '링크 추가' }).click()
  await github.getByRole('button', { name: 'fitroute/demo#12' }).click()
  await expect(github.getByRole('link', { name: 'fitroute/demo#12' })).toBeVisible()

  await github.getByRole('button', { name: '링크 추가' }).click()
  await expect(github.getByText('고를 수 있는 링크가 없어요.')).toBeVisible()
})

test('팀이 있으면 스위치로 공유를 켜고, 켠 동안 무엇이 보이는지 알린다', async ({ page }) => {
  await loginAs(page, '/experiences/1')
  const team = card(page, '팀 공유')
  await expect(team.getByRole('link', { name: /팀에 합류하면/ })).toBeVisible()
  await post(page, '/teams', { name: '스터디' })
  await moveTo(page, '/experiences/5')
  const toggle = team.getByRole('switch', { name: '팀 공유' })
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(toggle).toBeChecked()
  await expect(team.getByText(/체크아웃과 결과물 링크는 보이지 않아요/)).toBeVisible()
  await toggle.click()
  await expect(toggle).not.toBeChecked()
})
