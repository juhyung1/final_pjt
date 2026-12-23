import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 저장 버튼은 마지막으로 불러오거나 저장한 값과 다를 때만 눌리고, 저장 결과는 알림(토스트)으로 보인다.

const REASON = '바뀐 내용이 없어요'
const card = (page: Page, heading: string) => page.getByRole('form', { name: heading, exact: true })
const saveOf = (page: Page, heading: string) =>
  card(page, heading).getByRole('button', { name: '저장', exact: true })

test('개인정보: 변경을 눌러 펼친 닉네임이 바뀐 때만 저장하고, 취소하면 되돌아간다', async ({
  page,
}) => {
  await loginAs(page, '/settings')
  const input = page.getByRole('textbox', { name: /새 닉네임/ })
  const save = page.getByRole('button', { name: '저장', exact: true })
  const change = page.getByRole('button', { name: '닉네임 변경' })
  await expect(input).toHaveCount(0)
  await change.click()
  await expect(input).toBeFocused()
  const original = await input.inputValue()
  expect(original).not.toBe('')
  await expect(save).toBeDisabled()
  await expect(page.getByText(REASON)).toBeVisible()

  await input.fill(`${original} `)
  await expect(save).toBeDisabled()
  await input.fill('버릴이름')
  await expect(save).toBeEnabled()
  await page.getByRole('button', { name: '취소' }).click()
  await expect(input).toHaveCount(0)
  await expect(page.getByText(original, { exact: true }).last()).toBeVisible()

  await change.click()
  await expect(input).toHaveValue(original)
  await input.fill(' 새이름 ')
  await save.click()
  await expect(page.getByText('저장했어요')).toHaveCount(1)
  await expect(input).toHaveCount(0)
  await expect(page.locator('main').getByText('새이름', { exact: true })).toBeVisible()
})

test('관심 직무: 고른 순서만 다르면 바뀐 것이 아니다', async ({ page }) => {
  await loginAs(page, '/me?tab=roles')
  const save = saveOf(page, '관심 직무')
  const chips = page.getByRole('group', { name: '관심 직무' }).locator('label')
  await expect(chips.first()).toBeVisible()
  await expect(save).toBeDisabled()

  await chips.nth(0).click()
  await chips.nth(1).click()
  await expect(save).toBeEnabled()
  await save.click()
  await expect(page.getByText('저장했어요')).toHaveCount(1)
  await expect(save).toBeDisabled()

  // 하나를 뺐다가 다시 고르면 순서는 달라져도 같은 값이다
  await chips.nth(0).click()
  await expect(save).toBeEnabled()
  await chips.nth(0).click()
  await expect(save).toBeDisabled()
})

test('실험 제약: 저장하면 알림이 뜨고 다시 잠긴다', async ({ page }) => {
  await loginAs(page, '/me?tab=limits')
  const save = saveOf(page, '실험 제약')
  const input = page.getByRole('textbox', { name: '프로젝트명' })
  await expect(card(page, '실험 제약').getByText(REASON)).toBeVisible()
  await input.fill('저장 버튼 확인')
  await expect(save).toBeEnabled()
  await save.click()
  await expect(page.getByText('저장했어요')).toHaveCount(1)
  await expect(save).toBeDisabled()
  await expect(page.getByRole('button', { name: '저장됨' })).toHaveCount(0)
})

test('지원 현황: 저장·삭제 결과가 알림으로 뜨고 알림에서 목록으로 간다', async ({ page }) => {
  await loginAs(page, '/postings/live/900001')
  const manage = page.locator('#posting-panel-manage')
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await page.getByRole('tab', { name: '지원 현황' }).click()
  }
  const status = manage.getByRole('combobox', { name: /지원 상태/ })
  const save = manage.getByRole('button', { name: '저장', exact: true })
  await status.selectOption('PLANNED')
  await save.click()
  await expect(page.getByText('저장했어요')).toHaveCount(1)
  await expect(save).toBeDisabled()

  await manage.getByRole('button', { name: '관리 기록 삭제' }).click()
  const confirm = page.locator('[role=dialog], [role=alertdialog]')
  await confirm.getByRole('button', { name: '삭제', exact: true }).click()
  await expect(page.getByText('지웠어요')).toHaveCount(1)

  await status.selectOption('PLANNED')
  await save.click()
  await page.getByRole('button', { name: '지원 관리 보기' }).last().click()
  await expect(page).toHaveURL(/\/schedules$/)
})

test('자소서 최종본 저장: 저장하면 잠기고, 글을 고치거나 그냥 저장한 뒤에는 다시 눌린다', async ({
  page,
}) => {
  await loginAs(page, '/postings/1/cover-letter')
  await page.getByRole('textbox', { name: '문항' }).fill('지원 동기')
  const text = page.getByRole('textbox', { name: '초안 글' })
  await text.fill('서버를 직접 만들고 배포했어요.')
  await page.getByRole('button', { name: '첨삭 받기' }).click()
  await page.getByRole('button', { name: '전·후 비교하기' }).click({ timeout: 15_000 })
  await page.getByRole('button', { name: '이대로 확정' }).click()

  const final = page.getByRole('button', { name: '최종본 저장' })
  await expect(final).toBeEnabled()
  await final.click()
  await expect(page.getByText('최종본을 저장했어요')).toHaveCount(1)
  await expect(final).toBeDisabled()
  await expect(page.getByText(REASON)).toBeVisible()
  await expect(page.getByRole('button', { name: '저장됨' })).toHaveCount(0)
  await final.scrollIntoViewIfNeeded()
  await page.screenshot({ path: test.info().outputPath('cover-final.png') })

  // 문항을 더하면 저장할 내용이 달라진다. 위의 "저장"은 최종본이 아니므로 최종본 저장은 계속 눌린다
  await page.getByRole('button', { name: '문항 추가' }).click()
  await page
    .getByRole('button', { name: /^문항 1/ })
    .first()
    .click()
  await expect(final).toBeEnabled()
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('button', { name: '저장', exact: true })).toBeDisabled()
  await expect(final).toBeEnabled()
})
