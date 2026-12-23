import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 배포하면 옛 화면 파일이 서버에서 사라진다. 열어 둔 탭이 그 파일을 못 받을 때를 요청을 끊어 흉내 낸다.
const failToast = (page: Page) => page.getByText('화면을 불러오지 못했어요')

/** 화면 파일을 times 번까지 못 받게 한다. 그 뒤로 문서가 새로 열린 횟수를 센다. */
async function loseView(page: Page, file: string, times: number) {
  await page.route(`**/src/views/${file}*`, (route) => route.abort(), { times })
  const opened = { count: 0 }
  page.on('domcontentloaded', () => opened.count++)
  return opened
}

/** 메뉴를 누른 것처럼 화면 안에서 이동한다. 이동 실패는 화면이 처리하므로 여기서는 삼킨다. */
async function goToSettings(page: Page) {
  await page.evaluate(async () => {
    const { default: router } = await import('/src/router/index.ts' as string)
    router.push('/settings').catch(() => {})
  })
}

test('화면 파일이 사라졌으면 가려던 화면을 새 버전으로 다시 연다', async ({ page }) => {
  await page.goto('/login')
  const signup = page.locator('a[href^="/signup"]').first()
  await expect(signup).toBeVisible()
  const opened = await loseView(page, 'auth/SignupView.vue', 1)
  await signup.click()

  await expect(page).toHaveURL(/\/signup/)
  await expect(page.getByRole('heading', { name: '회원가입' })).toBeVisible()
  expect(opened.count).toBe(1)
})

test('다시 열어도 파일이 없으면 되풀이하지 않고 안내한다', async ({ page }) => {
  await loginAs(page, '/home')
  const opened = await loseView(page, 'auth/SettingsView.vue', 100)
  await goToSettings(page)

  await expect(failToast(page)).toBeVisible()
  expect(opened.count).toBe(1)
})

test('서버가 답하지 않으면 보던 화면을 그대로 두고 안내한다', async ({ page }) => {
  await loginAs(page, '/home')
  const opened = await loseView(page, 'auth/SettingsView.vue', 100)
  await page.route(
    (url) => url.pathname === '/',
    (route) => route.abort(),
  )
  await goToSettings(page)

  await expect(failToast(page)).toBeVisible()
  await expect(page).toHaveURL(/\/home/)
  expect(opened.count).toBe(0)
})

test('서버를 확인하는 사이 다른 화면으로 가면 그 화면에 그대로 둔다', async ({ page }) => {
  await loginAs(page, '/home')
  const opened = await loseView(page, 'auth/SettingsView.vue', 100)
  let answer = () => {}
  const held = new Promise<void>((resolve) => (answer = resolve))
  let isAsked = false
  await page.route(
    (url) => url.pathname === '/',
    async (route) => {
      isAsked = true
      await held
      await route.fulfill({ status: 200, body: '' })
    },
  )
  await goToSettings(page)
  await expect.poll(() => isAsked).toBe(true)
  await page.evaluate(async () => {
    const { default: router } = await import('/src/router/index.ts' as string)
    await router.push('/notifications')
  })
  const probed = page.waitForResponse((response) => new URL(response.url()).pathname === '/')
  answer()
  await probed

  await expect(page).toHaveURL(/\/notifications/)
  await expect(failToast(page)).toHaveCount(0)
  expect(opened.count).toBe(0)
})

test('브라우저가 저장소를 막으면 다시 열지 않고 안내한다', async ({ page }) => {
  await loginAs(page, '/home')
  const opened = await loseView(page, 'auth/SettingsView.vue', 100)
  await page.evaluate(() =>
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('막힘', 'SecurityError')
      },
    }),
  )
  await goToSettings(page)

  await expect(failToast(page)).toBeVisible()
  expect(opened.count).toBe(0)
})
