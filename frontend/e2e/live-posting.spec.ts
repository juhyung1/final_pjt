import { expect, test, type Page } from '@playwright/test'
import { loginAs, tourDialog } from './helpers'

// 실시간 공공기관 공고(12/22 팀 피드백 "등록 공고와 똑같게"): 목록 → 앱 안 상세 → 관심 저장 → 관심 공고에 보임 → 취소.
// mock 데이터는 메모리에만 있어서, 저장한 뒤에는 새로고침(page.goto) 없이 화면 안의 링크로만 이동한다.
const TITLE = '정보시스템 개발 담당자 채용 (예시)'

async function openLiveTab(page: Page) {
  await loginAs(page, '/postings?tab=live')
  await tourDialog(page)
    .getByRole('button', { name: '건너뛰기' })
    .click({ timeout: 1500 })
    .catch(() => {})
  await expect(tourDialog(page)).toHaveCount(0)
}

test('실시간 공고를 앱 안 상세에서 저장하면 관심 공고에 보이고, 취소하면 사라진다', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await openLiveTab(page)

  // 카드 전체를 누른다(제목 글자가 아니라 기관 이름 자리)
  // 왼쪽 "내 관심 공고" 줄과 헷갈리지 않게, 제목 글자만 링크인 목록 카드를 고른다
  const card = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: TITLE, exact: true }) })
  await card.getByText('예시공공기관 A').click({ force: true })
  await expect(page).toHaveURL(/\/postings\/live\/900001$/)
  await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
  await page.getByRole('tab', { name: '지원 요건' }).click()
  await expect(page.getByRole('heading', { name: '지원 자격' })).toBeVisible()
  await expect(page.getByRole('link', { name: '원문 보기 ↗' })).toHaveAttribute('target', '_blank')

  const heart = page.getByRole('button', { name: '관심 공고 저장' })
  await heart.click()
  await expect(page.getByText('마감일을 내 일정에 추가했어요')).toBeVisible()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)

  // 목록으로 돌아가면 카드에 관심 표시가 있고, 왼쪽 "내 관심 공고"에서 관심 공고 화면으로 간다
  await page
    .locator('main')
    .getByRole('link', { name: /공고 검색/ })
    .click()
  await expect(card.getByRole('button', { name: '관심 공고 저장' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await page.locator('main').getByRole('link', { name: '전체 보기 →' }).click()
  await expect(page).toHaveURL(/\/scraps/)
  const saved = page.getByRole('article').filter({ hasText: TITLE })
  await expect(saved).toContainText('공공기관')
  await expect(saved).not.toContainText('저장 이유')
  await expect(saved.getByRole('button', { name: '수정' })).toHaveCount(0)

  // 저장하면서 내 일정에 생긴 마감 일정을 누르면 상세로 간다. 거기서 취소한다
  // 넓은 화면은 왼쪽 사이드바의 "내 일정", 좁은 화면은 제목 줄의 "내 일정 보기"
  await page
    .locator('main, nav[aria-label="채용 공고 메뉴"]')
    .getByRole('link', { name: /^내 일정( 보기)?$/ })
    .click()
  await expect(page).toHaveURL(/\/schedules/)
  const schedule = page
    .locator('main')
    .getByRole('link', { name: new RegExp('정보시스템 개발 담당자') })
  await schedule.click()
  await expect(page).toHaveURL(/\/postings\/live\/900001$/)
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // 일정과 관심 공고에서 모두 사라진다
  await page.goBack()
  await expect(page).toHaveURL(/\/schedules/)
  await expect(page.locator('main').getByRole('heading', { name: '다가오는 일정' })).toBeVisible()
  await expect(schedule).toHaveCount(0)
  await page.goBack()
  await expect(page).toHaveURL(/\/scraps/)
  await expect(page.getByRole('heading', { level: 1, name: '관심 공고' })).toBeVisible()
  await expect(saved).toHaveCount(0)
  expect(errors).toEqual([])
})

test('실시간 탭에서 정렬·적용 조건 해제·달력 보기를 쓴다', async ({ page }) => {
  await openLiveTab(page)
  const titles = page.locator('main a[href^="/postings/live/"]')
  await expect(titles.first()).toHaveText(TITLE)

  await page.getByRole('group', { name: '정렬' }).getByRole('button', { name: '최신순' }).click()
  await expect(page).toHaveURL(/sort=latest/)
  await expect(titles.first()).toHaveText('상시 인재풀 등록: 개발 (예시)')

  await page.getByRole('button', { name: '달력으로 보기' }).click()
  await expect(page).toHaveURL(/tab=live/)
  await expect(page).toHaveURL(/view=calendar/)
  await expect(page.getByRole('button', { name: '다음 달 ›' })).toBeVisible()

  await page.getByRole('button', { name: '목록으로 보기' }).click()
  await expect(page).not.toHaveURL(/view=calendar/)
  await expect(titles.first()).toBeVisible()
})
