import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

const labTabs = (page: Page) => page.getByRole('group', { name: '실험실' })
const filter = (page: Page, name: '상태별 보기' | '기간별 보기') =>
  page.getByRole('group', { name })
const title = (page: Page) => page.getByRole('heading', { level: 1 })

/** 탭을 옮겨도 그대로여야 하는 것: 실험실 탭의 자리·크기·글자 크기, 필터의 시작 위치·칸 높이·글자 크기 */
async function measure(page: Page, filterName: '상태별 보기' | '기간별 보기') {
  // 웹 글꼴이 다 그려진 뒤에 잰다(대체 글꼴로 재면 너비가 1~2px 다르다)
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const tabs = await labTabs(page).boundingBox()
  const tabFont = await labTabs(page)
    .getByRole('button', { name: '내 실험' })
    .evaluate((el) => getComputedStyle(el).fontSize)
  const first = filter(page, filterName).getByRole('button').first()
  const chip = await first.boundingBox()
  const chipFont = await first.evaluate((el) => getComputedStyle(el).fontSize)
  return {
    tabs,
    tabFont,
    filterX: chip?.x,
    filterY: chip?.y,
    filterHeight: chip?.height,
    chipFont,
  }
}

test('실험실 탭을 오가도 제목 자리·탭은 그대로고 아래 내용만 바뀐다', async ({ page }) => {
  await loginAs(page, '/experiments')
  await expect(page.locator('[data-tour="experiment-actions"]')).toBeVisible()
  const before = await measure(page, '상태별 보기')

  // 직접 작성 버튼이 설명 글을 덮지 않는다
  const action = await page.locator('[data-tour="experiment-actions"]').boundingBox()
  const description = await page.locator('[data-tour="page-header"] p').evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const { x, y, width } = range.getBoundingClientRect()
    return { x, y, width }
  })
  if (!action) throw new Error('직접 작성하기 버튼을 찾지 못했다')
  const isBeside = description.x + description.width <= action.x
  expect(isBeside || action.y + action.height <= description.y).toBe(true)

  // 화면이 새로 그려지지 않았는지 보려고 탭 묶음에 표시를 남긴다
  await labTabs(page).evaluate((el) => el.setAttribute('data-kept', 'yes'))
  await labTabs(page).getByRole('button', { name: '챌린지' }).click()
  await expect(page).toHaveURL(/\/experiments\/challenges$/)
  await expect(title(page)).toHaveText('챌린지')
  await expect(labTabs(page)).toHaveAttribute('data-kept', 'yes')
  await expect(labTabs(page).getByRole('button', { name: '챌린지' })).toBeFocused()
  await expect(page.locator('[data-tour="experiment-actions"]')).toHaveCount(0)
  expect(await measure(page, '기간별 보기')).toEqual(before)

  await labTabs(page).getByRole('button', { name: '내 실험' }).click()
  await expect(title(page)).toHaveText('내 실험')
  await expect(labTabs(page)).toHaveAttribute('data-kept', 'yes')
  expect(await measure(page, '상태별 보기')).toEqual(before)

  await page.locator('[data-tour="experiment-actions"]').click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('실험실 탭을 내린 상태에서 옮겨도 스크롤 자리가 그대로고, 위로 올리면 잡아 둔 빈자리가 풀린다', async ({
  page,
}) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1000 })
  await loginAs(page, '/experiments/challenges')
  await expect(page.locator('article').first()).toBeVisible()
  const target = await page.evaluate(() => {
    window.scrollTo({ top: 60, behavior: 'instant' })
    return window.scrollY
  })
  expect(target).toBeGreaterThan(0)

  for (const name of ['내 실험', '챌린지']) {
    await labTabs(page).getByRole('button', { name }).click()
    await expect(title(page)).toHaveText(name)
    await page.waitForTimeout(800) // 불러오는 동안 문서가 짧아지는 때를 지난다
    expect(await page.evaluate(() => window.scrollY)).toBe(target)
  }

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect
    .poll(() =>
      page.locator('[data-tour="page-header"]').evaluate((el) => {
        const screen = el.closest<HTMLElement>('[style*="min-height"]')
        return screen === null
      }),
    )
    .toBe(true)
})

test('챌린지 기간 필터는 주소에 남고 뒤로 가기에도 유지된다', async ({ page }) => {
  await loginAs(page, '/experiments/challenges')
  const periods = filter(page, '기간별 보기')
  const cards = page.locator('article')
  await expect(cards).toHaveCount(12)

  await periods.getByRole('button', { name: /^예정/ }).click()
  await expect(page).toHaveURL(/\?period=upcoming$/)
  await expect(cards).toHaveCount(1)
  await expect(cards.first()).toContainText('예정')

  await periods.getByRole('button', { name: /^마감/ }).click()
  await expect(cards).toHaveCount(11)
  await page.goBack()
  await expect(page).toHaveURL(/\?period=upcoming$/)
  await expect(periods.getByRole('button', { name: /^예정/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(cards).toHaveCount(1)

  await periods.getByRole('button', { name: /^전체/ }).click()
  await expect(page).toHaveURL(/\/experiments\/challenges$/)
  await expect(cards).toHaveCount(12)
})

test('챌린지는 12개씩 나눠 보이고 ‹ › 와 번호로 옮긴다', async ({ page }) => {
  await loginAs(page, '/experiments/challenges')
  const cards = page.locator('article')
  const pager = page.getByRole('navigation', { name: '페이지 이동' })
  const prev = pager.getByRole('button', { name: '이전 페이지' })
  const next = pager.getByRole('button', { name: '다음 페이지' })
  await expect(cards).toHaveCount(12)
  await expect(prev).toBeDisabled()

  // ‹ 는 1 왼쪽, › 는 마지막 번호 오른쪽에 있다
  await expect(pager.getByRole('button')).toHaveText(['‹', '1', '2', '›'])
  await next.click()
  await expect(page).toHaveURL(/\?page=1$/)
  await expect(cards).toHaveCount(1)
  await expect(next).toBeDisabled()
  await expect(filter(page, '기간별 보기')).toBeInViewport() // 목록 맨 위부터 보인다

  // 새로고침·뒤로 가기에도 고른 쪽이 유지된다
  await page.reload()
  await expect(cards).toHaveCount(1)
  await prev.click()
  await expect(cards).toHaveCount(12)
  await page.goBack()
  await expect(cards).toHaveCount(1)

  // 기간을 바꾸면 첫 쪽부터 본다. 쪽이 하나여도 버튼은 보이고 눌리지 않는다
  await filter(page, '기간별 보기').getByRole('button', { name: /^마감/ }).click()
  await expect(page).toHaveURL(/\?period=ended$/)
  await expect(cards).toHaveCount(11)
  await expect(pager.getByRole('button', { name: '1' })).toHaveAttribute('aria-current', 'page')
  await expect(prev).toBeDisabled()
  await expect(next).toBeDisabled()
})

test('커뮤니티 게시판 아래에도 같은 페이지 버튼이 보인다', async ({ page }) => {
  await loginAs(page, '/community')
  const pager = page.getByRole('navigation', { name: '페이지 이동' })
  await expect(pager.getByRole('button', { name: '이전 페이지' })).toBeVisible()
  await expect(pager.getByRole('button', { name: '1' })).toHaveAttribute('aria-current', 'page')
  await expect(pager.getByRole('button', { name: '다음 페이지' })).toBeVisible()
})
