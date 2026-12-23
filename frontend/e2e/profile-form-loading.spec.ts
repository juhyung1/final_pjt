import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

// 내 정보를 불러오기 전에 칸을 고치면 늦게 온 응답이 그 값을 지웠다. 내 정보 응답만 붙잡아 두고 그동안 칸이 막히는지 본다.
const cases = [
  { path: '/me?tab=limits', role: 'textbox', name: '프로젝트 종료일' },
  { path: '/me?tab=roles', role: 'checkbox', name: '백엔드 개발자' },
  { path: '/settings', role: 'button', name: '닉네임 변경' },
] as const

for (const { path, role, name } of cases) {
  test(`${name} 칸은 내 정보를 불러온 뒤에만 고칠 수 있다`, async ({ page }) => {
    await loginAs(page, '/home')
    await page.evaluate(async (to) => {
      const { default: http } = await import('/src/api/http.ts' as string)
      const { default: router } = await import('/src/router/index.ts' as string)
      const send = http.defaults.adapter
      const held = new Promise<void>((resolve) => {
        document.addEventListener('e2e-release', () => resolve(), { once: true })
      })
      http.defaults.adapter = async (config: { url?: string }) => {
        if (config.url?.startsWith('/users/me')) await held
        return send(config)
      }
      await router.push(to)
    }, path)
    const field = page.locator('main').getByRole(role, { name })
    await expect(field).toBeDisabled()

    await page.evaluate(() => document.dispatchEvent(new Event('e2e-release')))
    await expect(field).toBeEnabled()
  })
}
