import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 경험 목록(디자인 v2): 검색, 직무로 거르기, 직무별 역량 색과 범례.
const rows = (page: Page) => page.locator('main article')
const searchBox = (page: Page) => page.getByRole('combobox', { name: '경험 검색' })

test('검색어는 Enter 로 찾고, 상세에 갔다가 뒤로 와도 남는다', async ({ page }) => {
  await loginAs(page, '/experiences')
  await expect(rows(page)).toHaveCount(5)
  await searchBox(page).fill('주문')
  await expect(rows(page)).toHaveCount(5)
  await searchBox(page).press('Enter')
  await expect(page).toHaveURL(/keyword=/)
  await expect(rows(page)).toHaveCount(1)
  await expect(page.getByText('검색: "주문"')).toBeVisible()

  await rows(page).getByRole('link').click()
  await expect(page).toHaveURL(/\/experiences\/4$/)
  await page.goBack()
  await expect(searchBox(page)).toHaveValue('주문')
  await expect(rows(page)).toHaveCount(1)

  await page.getByRole('button', { name: '검색: "주문" 조건 빼기' }).click()
  await expect(rows(page)).toHaveCount(5)
  await expect(searchBox(page)).toHaveValue('')
})

test('직무를 고르면 그 직무의 기록만 남고 검색어와 함께 쓴다', async ({ page }) => {
  await loginAs(page, '/experiences')
  const roles = page.getByRole('radiogroup', { name: '직무' })
  await roles.getByText('프론트엔드 개발자').click()
  await expect(page).toHaveURL(/jobRoleId=2/)
  await expect(rows(page)).toHaveCount(3)
  await searchBox(page).fill('SQL')
  // Enter 전에 다른 조건을 바꿔도 치던 글자는 남고 적용되지는 않는다
  await roles.getByText('데이터 분석가').click()
  await expect(page).toHaveURL(/jobRoleId=3/)
  await expect(page).not.toHaveURL(/keyword=/)
  await expect(searchBox(page)).toHaveValue('SQL')
  await searchBox(page).press('Enter')
  await expect(rows(page)).toHaveCount(2)
  await expect(page.getByRole('button', { name: '필터 (0)' })).toBeVisible()

  await searchBox(page).fill('%')
  await searchBox(page).press('Enter')
  await expect(page.getByText('조건에 맞는 기록이 없어요.')).toBeVisible()
  await page.locator('main').getByRole('button', { name: '필터 초기화' }).last().click()
  await expect(page).toHaveURL((url) => url.search === '')
  await expect(rows(page)).toHaveCount(5)
  await expect(roles.getByRole('radio', { name: '전체' })).toBeChecked()
})

test('역량 칩은 직무별 색이고 범례에 직무와 공통이 있다', async ({ page }) => {
  await loginAs(page, '/experiences')
  const legend = page.getByRole('list', { name: '역량 색 범례' })
  await expect(legend.getByRole('listitem')).toHaveText([
    '백엔드 개발자',
    '프론트엔드 개발자',
    '데이터 분석가',
    'QA 엔지니어',
    '공통',
  ])
  const color = (label: string) =>
    legend
      .getByRole('listitem')
      .filter({ hasText: label })
      .locator('> span')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
  const chip = (name: string) =>
    page.locator('main article li > span').filter({ hasText: name }).first()
  // mock: 화면 구현은 프론트엔드에만, SQL 작성은 백엔드와 데이터에 이어져 있다
  await expect(chip('화면 구현')).toHaveCSS('background-color', await color('프론트엔드'))
  await expect(chip('SQL 작성')).toHaveCSS('background-color', await color('공통'))
  await expect(chip('SQL 작성')).toHaveAttribute('title', '공통: 백엔드 개발자·데이터 분석가')
  await expectNoHorizontalOverflow(page)
})
