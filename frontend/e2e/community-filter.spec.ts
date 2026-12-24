import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 커뮤니티 목록(12/23): 정렬은 목록 위 왼쪽, 글쓰기 "+"는 오른쪽, 직무와 검색 범위는 검색창의 필터 창 안에 있다.
test('정렬은 왼쪽, 글쓰기는 오른쪽 한 줄이고 정렬을 고르면 주소가 바뀐다', async ({ page }) => {
  await loginAs(page, '/community')
  const main = page.locator('main')
  const sort = main.getByLabel('정렬')
  const write = main.getByRole('button', { name: '글쓰기', exact: true })
  await expect(write).toHaveCount(1)
  const sortBox = (await sort.boundingBox())!
  const writeBox = (await write.boundingBox())!
  expect(sortBox.x + sortBox.width).toBeLessThan(writeBox.x)
  expect(Math.abs(sortBox.y + sortBox.height / 2 - writeBox.y - writeBox.height / 2)).toBeLessThan(
    2,
  )
  await expectNoHorizontalOverflow(page)

  await sort.selectOption({ label: '좋아요순' })
  await expect(page).toHaveURL(/sort=likes/)
  await page.goBack()
  await expect(sort).toHaveValue('latest')

  // 찾은 글이 없어도 글쓰기는 그대로 있다
  await page.getByRole('combobox', { name: '게시글 검색' }).fill('없는글없는글')
  await page.getByRole('combobox', { name: '게시글 검색' }).press('Enter')
  await expect(main.getByRole('button', { name: '조건 지우기' })).toBeVisible()
  await expect(write).toBeVisible()
})

test('필터 창에서 직무와 검색 범위를 고르고 초기화한다', async ({ page }) => {
  await loginAs(page, '/community')
  const bar = page.locator('main').getByRole('search').first()
  const panel = page.getByRole('form', { name: '게시글 필터' })
  await bar.getByRole('button', { name: '필터 (0)' }).click()
  await expect(panel).toBeVisible()
  await expectNoHorizontalOverflow(page)

  // 등록 공고 필터와 같은 드롭다운: 전체가 맨 위, "직무 무관"이 맨 끝이다
  const role = panel.getByRole('combobox', { name: '직무' })
  await expect(role.locator('option')).toHaveText([
    '전체',
    '백엔드 개발자',
    '프론트엔드 개발자',
    '데이터 분석가',
    'QA 엔지니어',
    '직무 무관',
  ])
  await role.selectOption({ label: '백엔드 개발자' })
  await expect(page).toHaveURL(/jobRoleId=\d+/)
  await expect(role.locator('option:checked')).toHaveText('백엔드 개발자')
  await expect(bar.getByRole('button', { name: '필터 (1)' })).toBeVisible()
  await role.selectOption({ label: '직무 무관' })
  await expect(page).toHaveURL(/jobRoleId=none/)
  await panel.getByLabel('검색 범위').selectOption({ label: '제목' })
  await expect(bar.getByRole('button', { name: '필터 (2)' })).toBeVisible()

  await panel.getByRole('button', { name: '필터 초기화' }).click()
  await expect(page).not.toHaveURL(/jobRoleId|searchIn/)
  await expect(role).toHaveValue('')
  await panel.getByRole('button', { name: '필터 닫기' }).click()
  await expect(panel).toHaveCount(0)
})
