import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 쪽 이동 줄(BasePager): 한 쪽뿐이면 없고, 10쪽이 넘으면 양 끝에 « 첫 페이지 · » 마지막 페이지가 붙는다.
const pagerOf = (page: Page) => page.getByRole('navigation', { name: '페이지 이동' })

/** 게시글 목록 응답의 전체 글 수만 바꾼다(한 쪽 10개). 내용은 늘 첫 쪽의 것이라 어느 쪽이든 목록이 보인다. */
async function fakeTotalPosts(page: Page, total: number) {
  await page.evaluate(async (count) => {
    const path = '/src/api/http.ts'
    const http = (await import(path)).default
    const real = http.defaults.adapter
    http.defaults.adapter = async (config: { url?: string; params?: Record<string, unknown> }) => {
      if (config.url !== '/posts') return real(config)
      const res = await real({ ...config, params: { ...config.params, page: 0 } })
      const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
      return { ...res, data: { ...data, totalElements: count } }
    }
  }, total)
  // 새로고침하면 바꾼 응답이 사라지므로 화면은 라우터로 옮긴다
  await page.evaluate(() => {
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: { config: { globalProperties: { $router: { push: (p: string) => void } } } }
    }
    root.__vue_app__.config.globalProperties.$router.push('/community')
  })
  await expect(page).toHaveURL(/\/community/)
}

test('한 쪽뿐인 목록에는 쪽 이동 줄이 없다', async ({ page }) => {
  await loginAs(page, '/postings')
  await fakeTotalPosts(page, 10)
  await expect(page.locator('main a[href*="/community/"]').first()).toBeVisible()
  await expect(pagerOf(page)).toHaveCount(0)
})

test('10쪽까지는 « » 가 없다', async ({ page }) => {
  await loginAs(page, '/postings')
  await fakeTotalPosts(page, 100)
  await expect(pagerOf(page).getByRole('button')).toHaveText(['‹', '1', '2', '3', '4', '5', '›'])
})

test('10쪽이 넘으면 « » 로 처음과 끝에 가고, 한 줄에 들어간다', async ({ page }) => {
  await loginAs(page, '/postings')
  await fakeTotalPosts(page, 1250)
  const pager = pagerOf(page)
  const first = pager.getByRole('button', { name: '첫 페이지' })
  const last = pager.getByRole('button', { name: '마지막 페이지' })
  await expect(pager.getByRole('button')).toHaveText(['«', '‹', '1', '2', '3', '4', '5', '›', '»'])
  await expect(first).toBeDisabled()

  await last.click()
  await expect(page).toHaveURL(/page=124/)
  await expect(pager.getByRole('button', { name: '125' })).toHaveAttribute('aria-current', 'page')
  await expect(last).toBeDisabled()
  // 세 자리 번호에서도 칸이 화면 밖으로 나가지 않는다
  await expectNoHorizontalOverflow(page)
  const width = page.viewportSize()!.width
  for (const button of [first, last]) {
    const box = (await button.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
  }
  await pager.scrollIntoViewIfNeeded()
  await page.screenshot({ path: test.info().outputPath('pager.png') })

  await first.click()
  await expect(page).not.toHaveURL(/page=/)
  await expect(first).toBeDisabled()
})
