import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 검색창(12/23): "검색" 버튼 없이 Enter 로 찾고, 왼쪽 핏루트 표시로 초기화하고, 오른쪽 깔때기 버튼으로 필터 창을 연다.

for (const path of ['/postings', '/postings?tab=live', '/community', '/jobs']) {
  test(`${path}: "검색" 버튼이 없고 Enter 로 찾으며, 핏루트 표시를 누르면 검색어가 지워진다`, async ({
    page,
  }) => {
    await loginAs(page, path)
    const bar = page.locator('main').getByRole('search').first()
    const input = bar.getByRole('combobox')
    await expect(input).toBeVisible()
    await expect(bar.getByRole('button', { name: '검색', exact: true })).toHaveCount(0)
    await input.fill('데이터')
    await input.press('Enter')
    await expect(page).toHaveURL(/keyword=/)
    await bar.getByRole('button', { name: '검색 초기화' }).click()
    await expect(page).not.toHaveURL(/keyword=/)
    await expect(input).toHaveValue('')
    await expectNoHorizontalOverflow(page)
  })
}

test('적용하지 않은 검색어만 있어도 핏루트 표시가 지운다', async ({ page }) => {
  await loginAs(page, '/postings')
  const input = page.getByRole('combobox', { name: '공고 검색어' })
  await input.fill('백엔드')
  await page.getByRole('button', { name: '검색 초기화' }).click()
  await expect(input).toHaveValue('')
  await expect(page.locator('main article').first()).toBeVisible()
})

for (const [path, name] of [
  ['/postings', '공고 필터'],
  ['/postings?tab=live', '실시간 공고 필터'],
]) {
  test(`${name}: 깔때기 버튼으로 검색창 바로 아래에 열리고, ×·Esc·바깥 누르기로 닫힌다`, async ({
    page,
  }) => {
    await loginAs(page, path)
    const bar = page.locator('main').getByRole('search').first()
    const funnel = bar.getByRole('button', { name: /^필터 \(/ })
    const panel = page.getByRole('form', { name, exact: true })
    await expect(panel).toHaveCount(0)

    await funnel.click()
    await expect(panel).toBeVisible()
    await expect(funnel).toHaveAttribute('aria-expanded', 'true')
    const barBox = (await bar.boundingBox())!
    await expect
      .poll(async () => {
        const box = (await panel.boundingBox())!
        const right = Math.abs(box.x + box.width - (barBox.x + barBox.width))
        return right < 2 && box.y - (barBox.y + barBox.height) < 12
      })
      .toBe(true)
    await expectNoHorizontalOverflow(page)

    // 고르는 동안에는 열려 있고, 버튼에 적용한 조건 수가 붙는다
    await panel.getByText('상시채용', { exact: true }).click()
    await expect(bar.getByRole('button', { name: '필터 (1)' })).toBeVisible()
    await expect(panel).toBeVisible()

    await panel.getByRole('button', { name: '필터 닫기' }).click()
    await expect(panel).toHaveCount(0)
    await expect(funnel).toBeFocused()

    await funnel.click()
    await expect(panel).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(funnel).toBeFocused()

    await funnel.click()
    await expect(panel).toBeVisible()
    await page.locator('main').click({ position: { x: 2, y: 2 } }) // 창 바깥의 빈 여백(화면 제목은 눈에 보이지 않는다)
    await expect(panel).toHaveCount(0)

    // 핏루트 표시는 필터까지 지운다
    await bar.getByRole('button', { name: '검색 초기화' }).click()
    await expect(bar.getByRole('button', { name: '필터 (0)' })).toBeVisible()
  })
}

test('달력 보기에는 필터 버튼이 없고, 핏루트 표시를 눌러도 달력에 머문다', async ({ page }) => {
  await loginAs(page, `/postings?view=calendar&keyword=${encodeURIComponent('백엔드')}`)
  await expect(page.getByRole('button', { name: /^필터 \(/ })).toHaveCount(0)
  await page.getByRole('button', { name: '검색 초기화' }).click()
  await expect(page).not.toHaveURL(/keyword=/)
  await expect(page).toHaveURL(/view=calendar/)
})

test('달력 보기에서 지울 검색어가 없어도 핏루트 표시가 달력을 새로 받는다', async ({ page }) => {
  await loginAs(page, '/postings?view=calendar')
  const calendar = page.locator('main [aria-busy]')
  await expect(page.getByText(/^마감 \d+건$/).first()).toBeAttached()
  await expect(calendar).toHaveCount(0)
  // 불러오는 표시는 잠깐만 붙으므로 누르기 전에 지켜본다
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.querySelector('main [aria-busy]')) document.body.dataset.reloaded = 'true'
    }).observe(document.querySelector('main')!, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['aria-busy'],
    })
  })
  await page.getByRole('button', { name: '검색 초기화' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-reloaded', 'true')
  await expect(page).toHaveURL(/view=calendar/)
})
