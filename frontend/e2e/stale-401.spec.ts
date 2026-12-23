import { expect, test, type Page } from '@playwright/test'
import { login } from './helpers'

// 로그인·로그아웃 전에 보낸 요청의 401 은 이전 세션의 것이다. 새 계정으로 로그인한 뒤 늦게 와도 로그인을 풀지 않는다.

/** 응답을 붙잡아 둔 요청 하나를 보낸다. release 를 부르면 401 이 온다. */
async function holdRequest(page: Page) {
  await page.evaluate(async () => {
    const { default: http } = await import('/src/api/http.ts' as string)
    const held = window as unknown as { release: () => void; settled: Promise<number> }
    const gate = new Promise<void>((resolve) => (held.release = resolve))
    held.settled = http
      .get('/notifications', {
        adapter: async (config: unknown) => {
          await gate
          throw Object.assign(new Error('401'), { config, response: { status: 401, data: {} } })
        },
      })
      .catch((error: { response: { status: number } }) => error.response.status)
  })
}

const release = (page: Page) =>
  page.evaluate(() => {
    const held = window as unknown as { release: () => void; settled: Promise<number> }
    held.release()
    return held.settled
  })

const loginId = (page: Page) =>
  page.evaluate(async () => {
    const { useAuthStore } = await import('/src/stores/auth.ts' as string)
    return useAuthStore().user?.loginId ?? null
  })

test('다시 로그인한 뒤 늦게 온 이전 세션의 401 은 로그인을 풀지 않는다', async ({ page }) => {
  await login(page)
  await holdRequest(page)
  await page.evaluate(async () => {
    const { useAuthStore } = await import('/src/stores/auth.ts' as string)
    const { default: router } = await import('/src/router/index.ts' as string)
    await useAuthStore().logout()
    await useAuthStore().login('e2e-user', 'e2e-mock-pass')
    await router.push('/home')
  })
  expect(await release(page)).toBe(401) // 부른 쪽은 오류를 그대로 받는다
  await page.waitForTimeout(300)
  expect(await loginId(page)).toBe('e2e-user')
  await expect(page).toHaveURL(/\/home$/)
})

test('지금 로그인의 401 은 전처럼 로그인 화면으로 보낸다', async ({ page }) => {
  await login(page)
  await holdRequest(page)
  expect(await release(page)).toBe(401)
  await expect(page).toHaveURL(/\/login\?redirect=/)
  expect(await loginId(page)).toBeNull()
})
