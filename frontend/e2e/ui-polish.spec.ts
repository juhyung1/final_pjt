import { expect, test, type Locator } from '@playwright/test'
import { login, openScreen } from './helpers'

// WT-07 화면 추가 수정: 임시저장 줄, 상태 탭 표시 막대, 공고 상세 탭 줄. 폭 세 가지(360·390·1280)에서 돈다.
test.beforeEach(async ({ page }) => {
  await login(page)
})

/** 문서 기준 세로 위치(스크롤해도 같은 값) */
const documentY = (target: Locator) =>
  target.evaluate((el) => el.getBoundingClientRect().top + window.scrollY)

for (const path of ['/community/new', '/experiences/new']) {
  test(`${path}: 첫 임시저장 표시가 떠도 입력칸이 밀리지 않는다`, async ({ page }) => {
    await openScreen(page, path)
    const field = page.locator('main form input[type=text], main form textarea').first()
    await expect(field).toBeVisible()
    await field.scrollIntoViewIfNeeded()
    const before = await documentY(field)
    await field.fill('임시저장 확인')
    await expect(page.getByText(/임시저장됨 ·/)).toBeVisible()
    expect(await documentY(field)).toBeCloseTo(before, 0)
  })
}

test('자소서: 초안 칸에 글을 써도 아래 버튼이 움직이지 않는다', async ({ page }) => {
  await openScreen(page, '/postings/1/cover-letter')
  const draft = page.getByRole('textbox', { name: '초안 글' })
  await expect(page.getByText('첨삭할 글을 먼저 써 주세요')).toBeVisible()
  const card = page.locator('[aria-label="초안"]')
  const copy = card.getByRole('button', { name: '복사' })
  const before = { y: await documentY(copy), height: (await card.boundingBox())!.height }
  await draft.fill('임시 초안 글')
  await expect(page.getByText('첨삭할 글을 먼저 써 주세요')).toHaveCount(0)
  expect(await documentY(copy)).toBeCloseTo(before.y, 0)
  expect((await card.boundingBox())!.height).toBeCloseTo(before.height, 0)
})

/** 눌린 칸과 그 밑의 표시 막대가 같은 자리·크기인지(1px 오차) */
async function expectIndicatorCovers(group: Locator) {
  await expect
    .poll(() =>
      group.evaluate((el) => {
        const tab = el.querySelector('[data-tab-active="true"]')!.getBoundingClientRect()
        const bar = el.querySelector('[aria-hidden="true"]')!.getBoundingClientRect()
        return Math.max(
          Math.abs(tab.left - bar.left),
          Math.abs(tab.width - bar.width),
          Math.abs(tab.height - bar.height),
        )
      }),
    )
    .toBeLessThanOrEqual(1)
}

test('지원 현황 상태 탭: 탭 폭이 뒤늦게 바뀌어도 표시 막대가 눌린 칸을 덮는다', async ({ page }) => {
  await openScreen(page, '/scraps')
  await page.getByRole('button', { name: '지원 현황', exact: true }).or(
    page.getByRole('tab', { name: '지원 현황', exact: true }),
  ).click()
  const group = page.getByRole('group', { name: '지원 상태로 거르기' })
  await expectIndicatorCovers(group)
  // 건수가 늦게 채워지는 상황: 컨테이너 크기와 눌린 값은 그대로이고 칸 폭만 바뀐다
  await group.locator('[data-tab-active="true"]').evaluate((el) => {
    el.style.paddingRight = '40px'
  })
  await expectIndicatorCovers(group)
})

test('공고 상세 탭 줄: 가로로 넘치지 않고 누르는 높이는 44px 이상이다', async ({ page }) => {
  await openScreen(page, '/postings/1')
  const list = page.getByRole('tablist', { name: '공고 상세 구역' })
  await expect(list).toBeVisible()
  const overflow = () => list.evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(await overflow()).toBeLessThanOrEqual(0)
  for (const tab of await list.getByRole('tab').all()) {
    if (!(await tab.isVisible())) continue
    expect((await tab.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await tab.click()
    expect(await list.evaluate((el) => el.scrollLeft)).toBe(0)
    expect(await overflow()).toBeLessThanOrEqual(0)
  }
})
