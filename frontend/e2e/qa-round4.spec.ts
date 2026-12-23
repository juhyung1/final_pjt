import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, login, loginAs, openScreen } from './helpers'

// QA 4차(12/23): 왼쪽 메뉴 밑줄 아래 정렬, 첫 내용 줄의 버튼, 커뮤니티 목록 줄, 현재 비밀번호 확인, AI 남은 횟수.

const isWide = (page: Page) => page.viewportSize()!.width >= 1100
const box = async (target: Locator) => (await target.boundingBox())!
const main = (page: Page) => page.locator('#main')
const header = (page: Page) => main(page).locator('[data-tour="page-header"]')

/** 1100px 부터: 본문은 메뉴 제목 밑줄 아래, 첫 메뉴와 같은 높이에서 시작한다. */
async function expectBelowMenuLine(page: Page) {
  const menu = page.locator('div.container > nav')
  await expect(menu).toBeVisible()
  await expect(async () => {
    const line = await box(menu.locator('p'))
    const first = await box(menu.locator('li a').first())
    const content = await box(main(page))
    expect(content.y).toBeGreaterThanOrEqual(line.y + line.height)
    expect(Math.abs(content.y - first.y)).toBeLessThanOrEqual(1)
  }).toPass()
}

/** 넓으면 버튼이 첫 내용 줄의 오른쪽에, 좁으면 그 줄 위에 있다. */
async function expectButtonBesideRow(page: Page, button: Locator, row: Locator) {
  await expect(button).toBeVisible()
  await expect(row).toBeVisible()
  await expect(async () => {
    const b = await box(button)
    const r = await box(row)
    if (!isWide(page)) return expect(b.y + b.height).toBeLessThanOrEqual(r.y)
    expect(b.y).toBeLessThan(r.y + r.height)
    expect(b.y + b.height).toBeGreaterThan(r.y)
    const content = await box(main(page))
    expect(content.x + content.width - (b.x + b.width)).toBeLessThanOrEqual(content.width / 2)
  }).toPass()
}

test('커뮤니티: 글쓰기는 검색 줄에 있고 게시판 목록 줄에는 게시판 칩이 없다', async ({ page }) => {
  await loginAs(page, '/community')
  const write = header(page).getByRole('button', { name: '글쓰기' })
  const search = main(page).getByRole('combobox', { name: '검색 범위' })
  if (isWide(page)) {
    await expectBelowMenuLine(page)
    await expectButtonBesideRow(page, write, search)
    // 검색 줄과 겹치지 않는다
    const searchInput = await box(main(page).getByPlaceholder('검색어'))
    expect(searchInput.x + searchInput.width).toBeLessThan((await box(write)).x)
  }
  const row = main(page).locator('li').filter({ hasText: 'API 하나 만들어 본 실험 후기' }).first()
  await expect(row).toBeVisible()
  await expect(row.getByText('후기', { exact: true })).toHaveCount(0)
  // 숫자 순서: 조회 > 좋아요 > 댓글 > 스크랩
  const marks = await row
    .getByRole('img')
    .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''))
  expect(marks.map((mark) => mark.split(' ')[0])).toEqual(['조회', '좋아요', '댓글', '스크랩'])
  await expectNoHorizontalOverflow(page)
})

test('내 활동: 게시판이 섞인 목록에는 게시판 칩이 남는다', async ({ page }) => {
  await loginAs(page, '/community/activity')
  const row = main(page).locator('li').filter({ hasText: '신입 백엔드 포트폴리오' })
  await expect(row.getByText(/Q&A/)).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('경험 목록: 기록 작성은 첫 내용 줄에 있다', async ({ page }) => {
  await loginAs(page, '/experiences')
  const write = header(page).getByRole('link', { name: '기록 작성' })
  // 개발 서버에서는 검색 초안 줄이 첫 줄이고, 배포 화면에서는 필터 줄이 첫 줄이다
  const first = main(page).getByRole('searchbox', { name: '경험 검색어(디자인 초안)' })
  if (isWide(page)) await expectBelowMenuLine(page)
  await expectButtonBesideRow(page, write, first)
  await expectNoHorizontalOverflow(page)
})

test('공고 관리: 요약 만들기·공고 등록은 검색 줄에 있다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/postings')
  const create = header(page).getByRole('button', { name: '공고 등록' })
  const search = main(page).getByPlaceholder('제목·회사 검색')
  if (isWide(page)) await expectBelowMenuLine(page)
  await expectButtonBesideRow(page, create, search)
  await expectNoHorizontalOverflow(page)
})

test('내 일정: 목록 보기에서는 보기 전환·일정 추가가 상태 탭 줄에 있다', async ({ page }) => {
  await loginAs(page, '/schedules')
  const add = header(page).getByRole('button', { name: '일정 추가' })
  const tabs = main(page).getByRole('group', { name: '지원 상태로 거르기' })
  if (isWide(page)) await expectBelowMenuLine(page)
  await expectButtonBesideRow(page, add, tabs)
  if (isWide(page)) {
    // 마지막 탭이 버튼에 가려지지 않는다
    const last = await box(tabs.getByRole('button').last())
    const toggle = await box(header(page).locator('[data-tour="schedule-view"]'))
    expect(last.x + last.width).toBeLessThanOrEqual(toggle.x)
    const before = await box(add)
    await header(page).getByRole('button', { name: '달력' }).click()
    await expect(tabs).toBeHidden()
    expect(Math.abs((await box(add)).y - before.y)).toBeLessThanOrEqual(1)
  }
  await expectNoHorizontalOverflow(page)
})

test('설정: 현재 비밀번호 칸을 벗어나면 틀린 값을 바로 알린다', async ({ page }) => {
  await loginAs(page, '/settings?tab=password')
  await page.getByRole('button', { name: '비밀번호 변경' }).click()
  const current = main(page).locator('input[autocomplete="current-password"]')
  const next = main(page).locator('input[autocomplete="new-password"]').first()
  const mismatch = main(page).getByText('현재 비밀번호가 맞지 않아요.')

  await current.fill('wrong')
  await next.focus()
  await expect(mismatch).toBeVisible()
  await current.fill('e2e-mock-pass')
  await expect(mismatch).toHaveCount(0)
  await next.focus()
  await expect(mismatch).toHaveCount(0)
  await expectNoHorizontalOverflow(page)
})

test('AI 도우미 창에 남은 AI 횟수가 보인다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/settings')
  await page.getByRole('switch').click()
  await expect(page.getByRole('switch')).toBeChecked()
  await page.getByRole('button', { name: 'AI 도우미 열기' }).click()
  // mock 운영자 계정은 한도가 없다
  await expect(
    page.getByRole('dialog', { name: 'Fitroute AI 도우미' }).getByText('AI 횟수 제한이 없어요.'),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
})
