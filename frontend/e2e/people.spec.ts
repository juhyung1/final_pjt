import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 공개 프로필·팀 초대·내 GitHub 링크(12/23 디자인 v2). mock 서버만 쓴다.

async function noOverflow(page: Page) {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(over).toBeLessThanOrEqual(0)
}

const inviteRow = (page: Page) =>
  page.getByRole('main').getByRole('listitem').filter({ hasText: '팀에 초대받았어요' })

test('알림에서 팀 초대를 수락하면 팀 화면으로 가고, 팀원 이름은 공개 프로필로 간다', async ({
  page,
}) => {
  await loginAs(page, '/notifications')
  await inviteRow(page).getByRole('button', { name: '수락' }).click()
  await expect(page).toHaveURL(/\/team$/)
  const info = page.getByRole('complementary', { name: '팀 정보' })
  await expect(info.getByRole('heading', { name: '(테스트) 백엔드 스터디' })).toBeVisible()
  await expect(info.getByRole('link', { name: /또다른사용자/ })).toHaveAttribute(
    'href',
    '/users/11',
  )
  await noOverflow(page)

  // 초대 코드는 "팀원 초대" 창에서만 보인다
  await expect(page.getByText('TESTTEAM')).toHaveCount(0)
  await page.getByRole('button', { name: '팀원 초대' }).click()
  await expect(page.getByRole('dialog', { name: '팀원 초대' }).getByText('TESTTEAM')).toBeVisible()
})

test('팀 화면을 보는 채로 알림 창에서 수락해도 바로 팀 정보로 바뀐다', async ({ page }) => {
  await loginAs(page, '/team')
  await expect(page.getByRole('button', { name: '팀 만들기' })).toBeVisible()
  await page.getByRole('button', { name: /^알림/ }).first().click()
  await page.getByRole('button', { name: '수락' }).click()
  await expect(page.getByRole('complementary', { name: '팀 정보' })).toBeVisible()
  await expect(page.getByRole('button', { name: '팀 만들기' })).toHaveCount(0)
})

test('팀을 불러오는 중에 수락해도 로딩 화면에 머물지 않는다', async ({ page }) => {
  // 팀 조회가 끝나지 않는 상태를 만든다(mock 은 네트워크로 나가지 않아 개발 서버가 주는 모듈을 바꾼다)
  await page.route('**/src/api/teams.ts*', async (route) => {
    const response = await route.fetch()
    const source = await response.text()
    const call = /http\.get\(["']\/teams\/me["']\)/
    expect(source).toMatch(call)
    await route.fulfill({ response, body: source.replace(call, 'new Promise(() => {})') })
  })
  await loginAs(page, '/team')
  await page.getByRole('button', { name: /^알림/ }).first().click()
  await page.getByRole('button', { name: '수락' }).click()
  await expect(page.getByRole('complementary', { name: '팀 정보' })).toBeVisible()
})

test('팀 초대를 거절하면 그 알림이 사라진다', async ({ page }) => {
  await loginAs(page, '/notifications')
  await inviteRow(page).getByRole('button', { name: '거절' }).click()
  await expect(inviteRow(page)).toHaveCount(0)
  await expect(page).toHaveURL(/\/notifications$/)
})

test('공개 프로필: 멘토·관심 직무·활동을 보이고, 팀이 있을 때만 초대할 수 있다', async ({
  page,
}) => {
  await loginAs(page, '/users/3')
  await expect(page.getByRole('heading', { level: 1, name: '민지' })).toBeVisible()
  await expect(page.getByText('백엔드 개발자 · DevOps 엔지니어')).toBeVisible()
  await expect(page.getByText(/2026\.12\.11/)).toBeVisible()
  await expect(page.getByRole('button', { name: '팀 초대' })).toHaveCount(0)
  await noOverflow(page)
})

test('/github: 링크를 추가하면 경험 제목과 함께 모아 보인다', async ({ page }) => {
  await loginAs(page, '/github')
  await page.getByRole('button', { name: '링크 추가' }).click()
  const dialog = page.getByRole('dialog', { name: 'GitHub 링크 추가' })
  await dialog.getByRole('button', { name: '추가', exact: true }).click()
  await expect(dialog.getByText('링크를 붙일 경험을 골라 주세요.')).toBeVisible()

  await dialog.getByLabel(/GitHub 저장소 또는 PR 주소/).fill('https://github.com/octo/demo/pull/7')
  await dialog.getByRole('combobox', { name: /붙일 경험/ }).selectOption({ index: 1 })
  await dialog.getByRole('button', { name: '추가', exact: true }).click()
  await expect(dialog).toBeHidden()

  const list = page.getByRole('list', { name: '내 GitHub 링크' })
  await expect(list.getByRole('link', { name: /octo\/demo/ })).toHaveAttribute('target', '_blank')
  await expect(list.locator('a[href^="/experiences/"]')).toHaveCount(1)
  await noOverflow(page)
})
