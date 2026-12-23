import { expect, test } from '@playwright/test'
import { login, openScreen } from './helpers'

const SCREENS = [
  '/',
  '/me',
  '/me?tab=roles',
  '/me?tab=limits',
  '/me?tab=backup',
  '/settings',
  '/settings?tab=password',
  '/settings?tab=account',
  '/settings?tab=withdraw',
  '/shares',
  '/github',
  '/experiments/proposals',
  '/experiments/challenges',
  '/schedules',
  '/schedules?view=calendar',
  '/community/activity',
  '/notifications',
  '/experiences',
  '/experiences/new',
  '/experiences/1',
  '/analysis',
  '/analysis/progress',
  '/cards',
  '/experiments',
  '/experiments/1',
  '/experiments/2',
  '/experiments/3',
  '/experiments/2/retro',
  '/experiments/3/compare',
  '/experiments/challenges/1',
  '/jobs',
  '/jobs/1',
  '/jobs/compare?ids=1,2',
  '/postings',
  '/postings/1',
  '/scraps',
  '/cover-letters',
  '/team',
  '/community',
  '/community/1',
  '/applications',
  '/admin/dashboard',
]

// 다른 화면으로 합쳐져 넘어가는 옛 주소(직무 비교 → 직무 목록·비교, 12/23)
const MOVED: Record<string, string> = { '/jobs/compare?ids=1,2': '/jobs' }

test('서비스 소개는 로그인 없이 열린다', async ({ page }) => {
  await page.goto('/welcome')
  await expect(page.locator('h1').first()).toBeVisible()
})

for (const path of SCREENS) {
  test(`${path} 화면이 오류와 가로 넘침 없이 열린다`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await login(page)
    await openScreen(page, path)

    expect(new URL(page.url()).pathname).toBe(MOVED[path] ?? path.split('?')[0])
    await expect(page.locator('main')).toBeVisible()
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
    expect(errors).toEqual([])
  })
}
