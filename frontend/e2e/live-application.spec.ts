import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 실시간 공공기관 공고 상세를 등록 공고 상세와 같은 모양으로(12/22): 탭 → 지원 현황 저장 → 면접 일정 → S-21 "지원 현황" 목록.
// 세 폭(360·390·1280)에서 돈다. mock 데이터는 메모리에만 있어서, 저장한 뒤에는 새로고침(page.goto) 없이 화면 안의 링크로만 이동한다.
const TITLE = '정보시스템 개발 담당자 채용 (예시)'
const DETAIL = '/postings/live/900001'

const isDesktop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024

async function expectNoOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
}

test('실시간 공고 상세의 탭에서 지원 현황을 저장하면 지원 현황 목록과 내 일정에 보인다', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await loginAs(page, DETAIL)
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()

  // 상세 요강 탭이 먼저 열리고, 지원 자격 같은 요건은 지원 요건 탭에만 있다
  const info = page.getByRole('heading', { name: '채용 정보' })
  const qualification = page.getByRole('heading', { name: '지원 자격' })
  await expect(page.getByRole('tab', { name: '상세 요강' })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await expect(info).toBeVisible()
  await expect(qualification).toBeHidden()
  await expectNoOverflow(page)
  await page.getByRole('tab', { name: '지원 요건' }).click()
  await expect(qualification).toBeVisible()
  await expect(info).toBeHidden()
  await expectNoOverflow(page)

  // 지원 현황: 넓은 화면은 오른쪽에 늘 보이고, 좁은 화면은 탭으로 연다
  const manage = page.locator('#posting-panel-manage')
  const manageTab = page.getByRole('tab', { name: '지원 현황' })
  if (isDesktop(page)) {
    await expect(manageTab).toBeHidden()
  } else {
    await expect(manage).toBeHidden()
    await manageTab.click()
    await expect(qualification).toBeHidden()
  }
  await expect(manage).toBeVisible()
  await expect(manage).not.toContainText('AI')

  await manage.getByRole('combobox', { name: /지원 상태/ }).selectOption('INTERVIEW')
  await manage.getByLabel('메모 (선택)').fill('e2e 메모')
  await manage.getByRole('button', { name: '저장', exact: true }).click()
  const modal = page.getByRole('dialog', { name: '면접 일정을 만들까요?' })
  await modal.getByRole('button', { name: '일정 만들기' }).click()
  await expect(modal).toHaveCount(0)
  await expect(manage.getByRole('button', { name: '관리 기록 삭제' })).toBeVisible()
  await expectNoOverflow(page)

  // 지원 현황 목록으로: 관심 저장을 해 두고 공고 검색 → 관심 공고 → 지원 현황
  await page.getByRole('button', { name: '관심 공고 저장' }).click()
  await page
    .locator('main')
    .getByRole('link', { name: /실시간 공고/ })
    .click()
  await page.locator('main').getByRole('link', { name: '전체 보기 →' }).click()
  // 1100px 이상은 왼쪽 사이드바가, 그보다 좁으면 화면 안 탭과 링크가 이동을 맡는다
  const sidebar = page.getByRole('navigation', { name: '채용 공고 메뉴' })
  if (isDesktop(page)) await sidebar.getByRole('link', { name: '지원 현황' }).click()
  else await page.getByRole('button', { name: '지원 현황' }).click()
  const card = page
    .getByRole('region', { name: '지원 현황' })
    .getByRole('listitem')
    .filter({ hasText: TITLE })
  await expect(card).toContainText('공공기관')
  await expect(card).toContainText('면접')
  await expect(card).toContainText('메모 · e2e 메모')
  await expect(card.getByRole('link', { name: '자소서 쓰기' })).toHaveCount(0)
  await expectNoOverflow(page)

  // 목록에서 같은 상세로 돌아오면 저장한 값이 그대로다
  await card.getByRole('link', { name: TITLE }).click()
  await expect(page).toHaveURL(new RegExp(`${DETAIL}$`))
  if (!isDesktop(page)) await manageTab.click()
  await expect(manage.getByRole('combobox', { name: /지원 상태/ })).toHaveValue('INTERVIEW')
  await expect(manage.getByLabel('메모 (선택)')).toHaveValue('e2e 메모')

  // 면접 일정이 내 일정에 생기고, 그 일정도 실시간 상세로 간다
  await page.goBack()
  if (isDesktop(page)) await sidebar.getByRole('link', { name: '내 일정' }).click()
  else await page.getByRole('link', { name: '내 일정 보기' }).click()
  await expect(page).toHaveURL(/\/schedules/)
  const interview = page
    .locator('main')
    .getByRole('link', { name: new RegExp('정보시스템 개발 담당자.*면접') })
  await interview.first().click()
  await expect(page).toHaveURL(new RegExp(`${DETAIL}$`))
  expect(errors).toEqual([])
})

test('비회원은 등록 공고 상세처럼 로그인으로 가고, 돌아올 경로를 남긴다', async ({ page }) => {
  await page.goto(DETAIL)
  await expect(page).toHaveURL(
    (url) => url.pathname === '/login' && url.searchParams.get('redirect') === DETAIL,
  )
})
