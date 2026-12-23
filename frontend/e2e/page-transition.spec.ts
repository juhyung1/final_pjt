import { expect, test, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'

// 화면 이동 전환(12/23): 앱의 모든 화면 이동에 같은 전환이 돌고, 쿼리만 바뀌는 이동에는 돌지 않는다.
interface Watch {
  count: number
  skeleton: boolean
}
type WatchWindow = Window & { __vt: Watch }

/** 전환 횟수를 세고, 스켈레톤이 눈에 보인 적이 있는지 프레임마다 본다. mock 응답(300ms)은 latency 로 바꾼다. */
async function watchMoves(page: Page, latency: number) {
  await page.evaluate((ms) => {
    const w = window as unknown as WatchWindow
    w.__vt = { count: 0, skeleton: false }
    const start = document.startViewTransition.bind(document)
    document.startViewTransition = ((update: () => Promise<void>) => {
      w.__vt.count += 1
      return start(update)
    }) as typeof document.startViewTransition
    const wait = window.setTimeout.bind(window)
    window.setTimeout = ((run: () => void, delay?: number) =>
      wait(run, delay === 300 ? ms : delay)) as typeof window.setTimeout
    const look = () => {
      const seen = [...document.querySelectorAll('main .skeleton-dots')].some(
        (el) => getComputedStyle(el).visibility !== 'hidden',
      )
      if (seen) w.__vt.skeleton = true
      requestAnimationFrame(look)
    }
    look()
  }, latency)
}
const moves = (page: Page) => page.evaluate(() => (window as unknown as WatchWindow).__vt)
const settled = (page: Page) => expect(page.locator('html.is-page-moving')).toHaveCount(0)

/** 화면 안의 버튼 위치와 관계없이 라우터로 옮긴다. 주소를 여럿 주면 앞 이동을 기다리지 않고 이어서 부른다. */
const push = (page: Page, ...paths: string[]) =>
  page.evaluate(async (list) => {
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: {
        config: { globalProperties: { $router: { push: (p: string) => Promise<unknown> } } }
      }
    }
    const router = root.__vue_app__.config.globalProperties.$router
    await Promise.all(
      list.map(async (path, i) => {
        await new Promise((resolve) => setTimeout(resolve, i * 40))
        await router.push(path)
      }),
    )
  }, paths)

test('응답이 빠르면 스켈레톤 없이 내용이 바로 보이고, 쿼리만 바뀌면 전환이 돌지 않는다', async ({
  page,
}) => {
  await login(page)
  await openScreen(page, '/experiments')
  await watchMoves(page, 10)
  await push(page, '/experiments/1')
  await expect(page.locator('main h1[data-vt-name]')).toBeVisible()
  await settled(page)
  expect(await moves(page)).toEqual({ count: 1, skeleton: false })

  await push(page, '/postings')
  await settled(page)
  await push(page, '/postings?view=calendar')
  await expect(page).toHaveURL(/view=calendar/)
  expect((await moves(page)).count).toBe(2)
})

test('응답이 늦으면 전환이 끝난 뒤 스켈레톤이 보이고, 이전 화면에 멈춰 있지 않는다', async ({
  page,
}) => {
  await login(page)
  await openScreen(page, '/experiments')
  await watchMoves(page, 1500)
  await push(page, '/experiments/1')
  await settled(page)
  await expect(page.locator('main .skeleton-dots').filter({ visible: true }).first()).toBeVisible()
  await expect(page.locator('main h1[data-vt-name]')).toBeVisible()
})

test('빨리 여러 번 옮겨도 마지막 화면으로 끝나고 오류가 없다', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await login(page)
  await openScreen(page, '/experiments')
  await watchMoves(page, 50)
  await push(page, '/jobs', '/experiments/1', '/postings', '/community')
  await expect(page).toHaveURL(/\/community$/)
  await settled(page)
  await expect(page.locator('#main h1').first()).toHaveText('실험 후기')
  // 새 화면 제목으로 초점이 간다
  await expect(page.locator('#main h1').first()).toBeFocused()
  expect(errors).toEqual([])
})

test('앞 전환이 시작되기 전에 다시 옮겨도 앞 전환이 끝나지 않은 채 남지 않는다', async ({
  page,
}) => {
  await login(page)
  // 화면 파일을 미리 받아 두 번째 이동이 앞 전환의 콜백보다 먼저 확정되게 한다
  await openScreen(page, '/community')
  await openScreen(page, '/experiments')
  await push(page, '/community')
  await push(page, '/experiments')
  await settled(page)
  await page.evaluate(() => {
    const w = window as unknown as Window & { __updates: { started: number; ended: number } }
    w.__updates = { started: 0, ended: 0 }
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: {
        config: { globalProperties: { $router: { push: (p: string) => Promise<unknown> } } }
      }
    }
    const router = root.__vue_app__.config.globalProperties.$router
    const start = document.startViewTransition.bind(document)
    let first = true
    document.startViewTransition = ((update: () => Promise<void>) => {
      const transition = start(async () => {
        w.__updates.started += 1
        await update()
        w.__updates.ended += 1
      })
      if (first) {
        first = false
        void router.push('/community')
      }
      return transition
    }) as typeof document.startViewTransition
    void router.push('/jobs')
  })
  await expect(page).toHaveURL(/\/community$/)
  // 브라우저의 시간 제한(4초)이 아니라 바로 끝나야 한다
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __updates: unknown }).__updates), {
      timeout: 2000,
    })
    .toEqual({ started: 2, ended: 2 })
  await settled(page)
  await expect(page.locator('#main h1').first()).toHaveText('실험 후기')
})

test('움직임 줄이기 설정이면 전환을 쓰지 않는다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await login(page)
  await openScreen(page, '/experiments')
  await watchMoves(page, 10)
  await push(page, '/jobs')
  await expect(page.locator('#main h1').first()).toBeAttached()
  expect((await moves(page)).count).toBe(0)
})
