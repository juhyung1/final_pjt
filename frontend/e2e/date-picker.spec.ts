import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 공통 날짜 선택 창(BaseDateInput). 내 일정의 일정 추가 모달(범위 2000-01-01 ~ 2100-12-31)과 경험 작성 화면(2000-01-01 ~ 오늘)에서 본다.

async function openScheduleModal(page: Page) {
  await page.clock.install({ time: new Date('2026-12-22T10:00:00+09:00') })
  await loginAs(page, '/schedules')
  await page.getByRole('button', { name: '일정 추가' }).first().click()
  const modal = page.getByRole('dialog').first()
  await expect(modal).toBeVisible()
  return modal
}

const picker = (page: Page) => page.getByRole('dialog', { name: /날짜 선택$/ })

async function openPicker(page: Page, name = '날짜') {
  await page.getByRole('button', { name: `${name} 달력 열기`, exact: true }).click()
  await expect(picker(page)).toBeVisible()
  return picker(page)
}

test.describe('날짜 선택 창', () => {
  test('연도 목록은 고른 해까지 스크롤해 열리고 스크롤하면 위치가 따라 바뀐다', async ({
    page,
  }) => {
    const modal = await openScheduleModal(page)
    const input = modal.getByRole('textbox', { name: '날짜' })
    await input.fill('2070-05-05')
    const popup = await openPicker(page)
    await popup.getByRole('button', { name: /연도 고르기/ }).click()

    const list = popup.getByRole('listbox', { name: '연도' })
    const selected = list.getByRole('option', { name: '2070년' })
    await expect(selected).toBeFocused()
    await expect(selected).toBeInViewport()
    const size = await list.evaluate((el) => ({ scroll: el.scrollHeight, shown: el.clientHeight }))
    expect(size.scroll).toBeGreaterThan(size.shown)

    // 스크롤 상자의 scrollTop 이 바뀐다 = 막대 손잡이가 위치를 따라간다(브라우저 기본 스크롤 막대)
    const before = await list.evaluate((el) => el.scrollTop)
    expect(before).toBeGreaterThan(0)
    await list.hover()
    await page.mouse.wheel(0, -400)
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeLessThan(before)
    await list.evaluate((el) => (el.scrollTop = 0))
    await expect(list.getByRole('option', { name: '2000년' })).toBeInViewport()
    await expect(selected).not.toBeInViewport()
  })

  test('연도·월·일을 고르면 칸이 채워지고 모달은 "작성 중"으로 안다', async ({ page }) => {
    const modal = await openScheduleModal(page)
    const popup = await openPicker(page)
    await popup.getByRole('button', { name: /연도 고르기/ }).click()
    await popup.getByRole('option', { name: '2028년' }).click()
    await popup.getByRole('option', { name: '2월', exact: true }).click()
    await popup.getByRole('gridcell', { name: '2028년 2월 29일' }).click()

    await expect(popup).toBeHidden()
    await expect(modal.getByRole('textbox', { name: '날짜' })).toHaveValue('2028-02-29')
    await expect(page.getByRole('button', { name: '날짜 달력 열기', exact: true })).toBeFocused()
    await modal.getByRole('button', { name: '닫기' }).click()
    await expect(modal.getByText('작성 중인 내용이 있어요')).toBeVisible()
  })

  test('손으로 친 날짜는 YYYY-MM-DD 로 정리하고, 잘못 친 글자는 남긴 채 저장을 막는다', async ({
    page,
  }) => {
    const modal = await openScheduleModal(page)
    await modal.locator('select').first().selectOption({ index: 1 })
    await modal.getByLabel('제목').fill('e2e 날짜 입력')
    const input = modal.getByRole('textbox', { name: '날짜' })

    await input.fill('20261230')
    await input.blur()
    await expect(input).toHaveValue('2026-12-30')
    await input.fill('2026.1.5')
    await input.blur()
    await expect(input).toHaveValue('2026-01-05')

    for (const bad of ['2026-02-30', '2026-12', '내일']) {
      await input.fill(bad)
      await input.press('Enter')
      await expect(input).toHaveValue(bad)
      await expect(input).toHaveAttribute('aria-invalid', 'true')
      await expect(modal.getByText('날짜를 YYYY-MM-DD 형식으로 확인해 주세요.')).toBeVisible()
      await modal.locator('button[type=submit]').click()
      await expect(modal).toBeVisible()
      await expect(input).toBeFocused()
    }

    // 범위 밖 날짜는 값을 넘기고 화면의 기존 검사가 막는다
    await input.fill('1999-12-31')
    await modal.locator('button[type=submit]').click()
    await expect(modal.getByText(/2000-01-01부터 2100-12-31 사이/)).toBeVisible()

    await input.fill('2026-12-30')
    await modal.locator('button[type=submit]').click()
    await expect(modal).toBeHidden()
  })

  test('선택 값 칸은 잘못 친 글자가 있으면 빈 값으로 저장하지 않는다', async ({ page }) => {
    await loginAs(page, '/me?tab=limits')
    const input = page.getByRole('textbox', { name: '프로젝트 종료일' })
    // 저장 버튼은 바뀐 것이 있어야 눌린다. 불러오기가 끝난 뒤 다른 칸을 고쳐 둔다
    await expect(page.getByText('바뀐 내용이 없어요')).toBeVisible()
    await page.getByRole('textbox', { name: '프로젝트명' }).fill('e2e 프로젝트')
    await input.fill('2026-13-40')
    const save = page.locator('form').filter({ has: input }).locator('button[type=submit]')
    await input.blur()
    await expect(page.getByText('날짜를 YYYY-MM-DD 형식으로 확인해 주세요.')).toBeVisible()
    await save.click()
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('2026-13-40')
    await expect(page.getByText('저장했어요')).toHaveCount(0)

    // 선택 값은 창의 "지우기"로 비운다
    await input.fill('2027-03-01')
    const popup = await openPicker(page, '프로젝트 종료일')
    await popup.getByRole('button', { name: '지우기' }).click()
    await expect(input).toHaveValue('')
  })

  test('min·max 밖 날짜·달·연도는 고를 수 없다', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-22T10:00:00+09:00') })
    await loginAs(page, '/experiences/new')
    const popup = await openPicker(page, '시작일')
    await expect(popup.getByRole('gridcell', { name: '2026년 12월 22일' })).toBeEnabled()
    await expect(popup.getByRole('gridcell', { name: '2026년 12월 23일' })).toBeDisabled()
    await expect(popup.getByRole('button', { name: '다음 달' })).toBeDisabled()
    await expect(popup.getByRole('button', { name: '지우기' })).toHaveCount(0) // 필수 칸

    await popup.getByRole('button', { name: /연도 고르기/ }).click()
    const options = popup.getByRole('option')
    await expect(options.first()).toHaveText('2000')
    await expect(options.last()).toHaveText('2026')
    await popup.getByRole('option', { name: '2000년' }).click()
    await popup.getByRole('option', { name: '1월', exact: true }).click()
    await expect(popup.getByRole('button', { name: '이전 달' })).toBeDisabled()
  })

  test('키보드: 방향키·PageUp/Down·Enter 로 고르고 Esc 는 선택 창만 닫는다', async ({ page }) => {
    const modal = await openScheduleModal(page)
    const input = modal.getByRole('textbox', { name: '날짜' })
    await input.fill('2026-12-23')
    await input.press('Alt+ArrowDown')
    const popup = picker(page)
    await expect(popup.getByRole('gridcell', { name: '2026년 12월 23일' })).toBeFocused()

    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowDown')
    await expect(popup.getByRole('gridcell', { name: '2026년 12월 31일' })).toBeFocused()
    await page.keyboard.press('PageDown')
    await expect(popup.getByRole('gridcell', { name: '2027년 1월 31일' })).toBeFocused()
    await page.keyboard.press('PageDown')
    await expect(popup.getByRole('gridcell', { name: '2027년 2월 28일' })).toBeFocused()
    await page.keyboard.press('Shift+PageUp')
    await expect(popup.getByRole('gridcell', { name: '2026년 2월 28일' })).toBeFocused()

    // Tab 은 창 밖의 모달 칸으로 나가지 않는다
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab')
      expect(
        await page.evaluate(() => document.activeElement?.closest('[role=dialog] input') === null),
      ).toBe(true)
    }

    await page.keyboard.press('Escape')
    await expect(popup).toBeHidden()
    await expect(input).toBeFocused()
    await expect(input).toHaveValue('2026-12-23')
    await expect(modal).toBeVisible()
    await expect(modal.getByText('작성 중인 내용이 있어요')).toBeHidden()

    await input.press('Alt+ArrowDown')
    await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Enter')
    await expect(popup).toBeHidden()
    await expect(input).toHaveValue('2026-12-22')
    await expect(input).toBeFocused()
  })

  test('경험 목록 필터: 달력에서 고르면 바로 거르고, 치다 만 글자는 필터 초기화로 비운다', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-22T10:00:00+09:00') })
    await loginAs(page, '/experiences')
    // 좁은 화면은 필터가 접혀 있다
    const toggle = page.getByRole('button', { name: /^필터 \(/ })
    if (await toggle.isVisible()) await toggle.click()
    const from = page.getByRole('textbox', { name: '기간 시작' })
    const popup = await openPicker(page, '기간 시작')
    await popup.getByRole('button', { name: '오늘' }).click()
    await expect(page).toHaveURL(/from=2026-12-22/)
    await expect(from).toHaveValue('2026-12-22')

    const to = page.getByRole('textbox', { name: '기간 끝' })
    await to.fill('2026-12')
    await to.blur()
    await expect(to).toHaveAttribute('aria-invalid', 'true')
    // 결과가 없으면 빈 화면에도 같은 이름의 버튼이 늦게 생긴다. 필터 줄의 것을 누른다
    await page
      .getByRole('search', { name: '경험 기록 필터' })
      .getByRole('button', { name: '필터 초기화' })
      .click()
    await expect(page).not.toHaveURL(/from=/)
    await expect(from).toHaveValue('')
    await expect(to).toHaveValue('')
  })

  test('분석 기간: 날짜를 고르면 "직접 지정"으로 바뀌고, 바로 고르기가 칸을 다시 채운다', async ({
    page,
  }) => {
    await page.clock.install({ time: new Date('2026-12-22T10:00:00+09:00') })
    await loginAs(page, '/analysis')
    const start = page.getByRole('textbox', { name: '시작일' })
    const popup = await openPicker(page, '시작일')
    await popup.getByRole('gridcell', { name: '2026년 12월 1일' }).click()
    await expect(start).toHaveValue('2026-12-01')
    await expect(page.getByRole('radio', { name: '직접 지정' })).toBeChecked()
    await page.getByText('최근 7일', { exact: true }).click()
    await expect(start).toHaveValue('2026-12-16')
  })

  test('바깥을 누르면 선택 창만 닫히고 창은 화면 안에 다 보인다', async ({ page }) => {
    const modal = await openScheduleModal(page)
    const popup = await openPicker(page)
    const box = (await popup.boundingBox())!
    const viewport = page.viewportSize()!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
    // 창 안의 달력은 가로로 잘리지 않는다
    expect(await popup.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)

    await page.mouse.click(2, 2)
    await expect(popup).toBeHidden()
    await expect(modal).toBeVisible()
  })

  test('날짜·연도·월 화면과 5·6주인 달의 창 높이가 모두 같다', async ({ page }) => {
    await openScheduleModal(page)
    const popup = await openPicker(page)
    const box = async () => (await popup.boundingBox())!
    const first = await box()
    const expectSame = async () => {
      const now = await box()
      expect(now.height).toBe(first.height)
      expect(now.y).toBe(first.y)
      expect(now.y + now.height).toBeLessThanOrEqual(page.viewportSize()!.height)
      expect(await popup.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
      expect(await popup.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0)
    }

    // 2026년 12월(5주)부터 2027년 8월(6주)까지
    for (let i = 0; i < 8; i++) {
      await popup.getByRole('button', { name: '다음 달' }).click()
      await expectSame()
    }
    const grid = popup.getByRole('grid')
    await expect(grid.getByRole('row')).toHaveCount(7) // 요일 줄 + 6주
    expect((await grid.boundingBox())!.height).toBeLessThanOrEqual(268)

    await popup.getByRole('button', { name: /연도 고르기/ }).click()
    await expect(popup.getByRole('listbox', { name: '연도' })).toBeVisible()
    await expectSame()
    await popup.getByRole('option', { name: '2027년' }).click()
    await expect(popup.getByRole('listbox', { name: '월' })).toBeVisible()
    await expectSame()
  })

  test('범위를 주지 않은 칸의 연도는 2000 ~ 올해+5 이고 12개씩 보인다', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-22T10:00:00+09:00') })
    await loginAs(page, '/me?tab=limits')
    const input = page.getByRole('textbox', { name: '프로젝트 종료일' })
    await input.fill('')
    const popup = await openPicker(page, '프로젝트 종료일')
    await popup.getByRole('button', { name: /연도 고르기/ }).click()

    const list = popup.getByRole('listbox', { name: '연도' })
    const options = list.getByRole('option')
    await expect(options.first()).toHaveText('2000')
    await expect(options.last()).toHaveText('2031')
    await expect(list.getByRole('option', { name: '2026년' })).toBeInViewport({ ratio: 1 })
    // 상자 안에 걸친 항목 수: 한 번에 많아야 12개(마지막 줄이 덜 찬 곳에서는 11개)
    const shown = () =>
      list.evaluate((el) => {
        const box = el.getBoundingClientRect()
        return [...el.querySelectorAll('[role=option]')].filter((option) => {
          const r = option.getBoundingClientRect()
          return r.bottom > box.top + 1 && r.top < box.bottom - 1
        }).length
      })
    expect(await shown()).toBeLessThanOrEqual(12)
    await list.evaluate((el) => (el.scrollTop = 0))
    await expect.poll(shown).toBe(12)

    // 저장된 값이 기본 범위 밖이면 그 해까지 넓힌다
    await popup.press('Escape')
    await input.fill('1998-03-01')
    const again = await openPicker(page, '프로젝트 종료일')
    await again.getByRole('button', { name: /연도 고르기/ }).click()
    await expect(again.getByRole('option').first()).toHaveText('1998')
    await expect(again.getByRole('option', { name: '1998년' })).toBeFocused()
  })
})

test.describe('서울보다 하루 늦은 시간대', () => {
  test.use({ timezoneId: 'America/New_York' })

  test('면접 날짜 창의 오늘 버튼은 서울 날짜를 고른다', async ({ page }) => {
    // 서울 12월 22일 10시 = 뉴욕 12월 21일 20시
    await page.clock.install({ time: new Date('2026-12-22T10:00:00+09:00') })
    await loginAs(page, '/postings/live/900001')
    const manage = page.locator('#posting-panel-manage')
    if ((page.viewportSize()?.width ?? 0) < 1024) {
      await page.getByRole('tab', { name: '지원 현황' }).click()
    }
    await manage.getByRole('combobox', { name: /지원 상태/ }).selectOption('INTERVIEW')
    await manage.getByRole('button', { name: '저장', exact: true }).click()

    const modal = page.getByRole('dialog', { name: '면접 일정을 만들까요?' })
    const input = modal.getByRole('textbox', { name: '면접 날짜' })
    await input.fill('2026-12-25')
    const popup = await openPicker(page, '면접 날짜')
    await popup.getByRole('button', { name: '오늘', exact: true }).click()
    await expect(input).toHaveValue('2026-12-22')
  })
})

test('면접 일정의 날짜는 오늘부터 1년 안에서만 만든다', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-22T10:00:00+09:00') })
  await loginAs(page, '/postings/live/900001')
  const manage = page.locator('#posting-panel-manage')
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await page.getByRole('tab', { name: '지원 현황' }).click()
  }
  await manage.getByRole('combobox', { name: /지원 상태/ }).selectOption('INTERVIEW')
  await manage.getByRole('button', { name: '저장', exact: true }).click()

  const modal = page.getByRole('dialog', { name: '면접 일정을 만들까요?' })
  const input = modal.getByRole('textbox', { name: '면접 날짜' })
  const submit = modal.getByRole('button', { name: '일정 만들기' })
  const warning = modal.getByText('면접 날짜는 오늘부터 1년 안에서 골라 주세요.')
  await expect(input).toHaveValue('2026-12-22')

  const popup = await openPicker(page, '면접 날짜')
  await expect(popup.getByRole('gridcell', { name: '2026년 12월 21일' })).toBeDisabled()
  await popup.getByRole('button', { name: /연도 고르기/ }).click()
  await expect(popup.getByRole('option')).toHaveText(['2026', '2027'])
  await popup.press('Escape')

  for (const outside of ['2026-12-21', '2027-12-23']) {
    await input.fill(outside)
    await expect(warning).toBeVisible()
    await expect(submit).toBeDisabled()
    await input.press('Enter')
    await expect(modal).toBeVisible()
  }
  await input.fill('2027-12-22')
  await expect(warning).toBeHidden()
  await submit.click()
  await expect(modal).toHaveCount(0)
})
