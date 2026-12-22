import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 날짜 선택 창에서 휠로 달 넘기기. 내 일정(범위 2000-01-01 ~ 2100-12-31)과 경험 작성(2000-01-01 ~ 오늘)에서 본다.

async function openPicker(page: Page, path: string, name: string) {
  await page.clock.install({ time: new Date('2026-12-22T10:00:00+09:00') })
  await loginAs(page, path)
  if (path === '/schedules') await page.getByRole('button', { name: '일정 추가' }).first().click()
  await page.getByRole('button', { name: `${name} 달력 열기`, exact: true }).click()
  const popup = page.getByRole('dialog', { name: /날짜 선택$/ })
  await expect(popup).toBeVisible()
  return popup
}

// 넘긴 뒤 잠깐 쉬는 시간(100ms)이 있어 굴릴 때마다 기다린다.
async function wheel(page: Page, deltaY: number) {
  await page.mouse.wheel(0, deltaY)
  await page.waitForTimeout(150)
}

test.describe('날짜 선택 창 휠', () => {
  test('올리면 이전 달, 내리면 다음 달로 가고 제목과 날짜가 함께 바뀐다', async ({ page }) => {
    const popup = await openPicker(page, '/schedules', '날짜')
    const title = (text: string) => popup.getByRole('button', { name: `${text}, 연도 고르기` })
    await expect(title('2026년 12월')).toBeVisible()
    await popup.getByRole('grid').hover()

    await wheel(page, -100)
    await expect(title('2026년 11월')).toBeVisible()
    await expect(popup.getByRole('gridcell', { name: /^2026년 11월 30일/ })).toBeVisible()
    await expect(popup.getByRole('gridcell', { name: /12월/ })).toHaveCount(0)

    await wheel(page, 100)
    await wheel(page, 100)
    await expect(title('2027년 1월')).toBeVisible()
    await wheel(page, -100)
    await expect(title('2026년 12월')).toBeVisible()
  })

  test('넘긴 달에서 Enter 를 누르면 보이는 달의 날짜가 들어간다', async ({ page }) => {
    const popup = await openPicker(page, '/schedules', '날짜')
    await popup.getByRole('grid').hover()
    await wheel(page, -100)
    await expect(popup.getByRole('gridcell', { name: /^2026년 11월 22일/ })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(popup).toBeHidden()
    await expect(page.getByRole('textbox', { name: '날짜' })).toHaveValue('2026-11-22')
  })

  test('고를 수 있는 범위 밖의 달로는 넘어가지 않는다', async ({ page }) => {
    const popup = await openPicker(page, '/experiences/new', '시작일')
    await popup.getByRole('grid').hover()
    await wheel(page, 100)
    await expect(popup.getByRole('button', { name: /^2026년 12월/ })).toBeVisible()
    await wheel(page, -100)
    await expect(popup.getByRole('button', { name: /^2026년 11월/ })).toBeVisible()
  })
})
