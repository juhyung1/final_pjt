import { expect, test } from '@playwright/test'

// 새로고침 때 뜨는 전체 화면 로딩: 첫 데이터가 다 온 뒤에 걷히고, 그 뒤 스켈레톤이 이어서 나오지 않는다.
test('전체 로딩이 걷혔을 때 스켈레톤 없이 내용이 보인다', async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const cover = document.getElementById('boot-loading')
      const state = window as unknown as { skeletonsAtReveal?: number }
      if (cover?.classList.contains('is-leaving') && state.skeletonsAtReveal === undefined)
        state.skeletonsAtReveal = document.querySelectorAll('#app main .skeleton-dots').length
    }).observe(document, { subtree: true, childList: true, attributes: true })
  })
  await page.goto('/jobs', { waitUntil: 'commit' })
  await expect(page.locator('#boot-loading')).toBeVisible()
  await expect(page.locator('#boot-loading')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveClass(/is-booting/)
  expect(
    await page.evaluate(
      () => (window as unknown as { skeletonsAtReveal?: number }).skeletonsAtReveal,
    ),
  ).toBe(0)
})
