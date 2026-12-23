import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 새로고침 때 뜨는 전체 화면 로딩(utils/bootLoading.ts).

interface BootLog {
  skeletonsWhileCovered: number
  skeletonsAtReveal?: number
  appInertWhileCovered?: boolean
}
const readLog = (page: Page) =>
  page.evaluate(() => (window as unknown as { bootLog: BootLog }).bootLog)

/** 로그인한 채로 직무 비교 화면을 새로고침한다. 덮여 있을 때와 걷히는 순간의 화면을 적어 둔다. */
async function reloadJobs(page: Page) {
  await loginAs(page, '/jobs')
  await page.addInitScript(() => {
    const log: BootLog = { skeletonsWhileCovered: 0 }
    ;(window as unknown as { bootLog: BootLog }).bootLog = log
    const count = () => document.querySelectorAll('#app main .skeleton-dots').length
    new MutationObserver(() => {
      const cover = document.getElementById('boot-loading')
      if (!cover || log.skeletonsAtReveal !== undefined) return
      if (cover.classList.contains('is-leaving')) {
        log.skeletonsAtReveal = count()
        return
      }
      log.skeletonsWhileCovered = Math.max(log.skeletonsWhileCovered, count())
      if (count() > 0) log.appInertWhileCovered = document.getElementById('app')?.inert
    }).observe(document, { subtree: true, childList: true, attributes: true })
  })
  await page.reload({ waitUntil: 'commit' })
}

test('직무 비교 화면을 새로고침하면 스켈레톤은 덮개 아래에서 끝나고, 걷히면 바로 내용이 보인다', async ({
  page,
}) => {
  await reloadJobs(page)
  await expect(page.locator('#boot-loading')).toHaveCount(0)
  await expect(page).toHaveURL(/\/jobs$/)
  await expect(page.getByRole('heading', { level: 1, name: '직무 목록·비교' })).toBeVisible()
  await expect(page.locator('main li').first()).toBeVisible()
  const log = await readLog(page)
  expect(log.skeletonsWhileCovered).toBeGreaterThan(0) // 데이터를 실제로 기다렸다
  expect(log.skeletonsAtReveal).toBe(0)
})

test('덮여 있는 동안에는 아래 화면을 키보드로 조작할 수 없고, 걷히면 풀린다', async ({ page }) => {
  await reloadJobs(page)
  await expect(page.locator('#boot-loading')).toHaveCount(0)
  expect((await readLog(page)).appInertWhileCovered).toBe(true)
  expect(await page.evaluate(() => document.querySelectorAll('body > [inert]').length)).toBe(0)
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: '본문으로 건너뛰기' })).toBeFocused()
})
