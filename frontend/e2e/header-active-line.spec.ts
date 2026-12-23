import { expect, test } from '@playwright/test'
import { login, openScreen } from './helpers'

test('현재 메뉴의 파란 선이 헤더 아래 선과 같은 줄에 있다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '가운데 메뉴는 넓은 화면에만 있다')
  await login(page)
  await openScreen(page, '/postings')
  const gap = () =>
    page.evaluate(() => {
      const link = document.querySelector('nav[aria-label="주 메뉴"] a[aria-current="page"]')!
      const item = link.parentElement!.getBoundingClientRect()
      const line = item.bottom - parseFloat(getComputedStyle(link, '::after').bottom)
      return Math.abs(line - document.querySelector('header')!.getBoundingClientRect().bottom)
    })
  expect(await gap()).toBeLessThan(0.5)
  await page.getByRole('link', { name: '채용 공고' }).first().hover()
  expect(await gap()).toBeLessThan(0.5)
})
