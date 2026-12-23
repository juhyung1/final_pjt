import { expect, test } from '@playwright/test'
import { login, openScreen } from './helpers'

// 운영 화면(12/23 디자인 v2). mock 만 쓴다.
test('대시보드의 처리할 일을 누르면 그 조건의 공고만 보인다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/dashboard')
  await expect(page.locator('main dl > div')).toHaveCount(4)
  await page.getByRole('link', { name: /추출 실패 공고/ }).click()
  await expect(page).toHaveURL(/\/admin\/postings\?extractStatus=FAILED$/)
  await expect(page.getByLabel('추출 상태', { exact: true })).toHaveValue('FAILED')
  await expect(page.locator('main li')).toHaveCount(1)
  await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toBeVisible()
})

test('공고 삭제는 수정 창 안에 있고, 취소하면 적던 수정 창으로 돌아간다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/postings')
  await expect(page.locator('main').getByText('삭제', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '백엔드 신입 개발자 수정' }).click()
  const edit = page.getByRole('dialog', { name: '공고 수정' })
  await expect(edit.getByRole('button', { name: '다시 추출' })).toBeEnabled()
  await edit.getByLabel(/^제목/).fill('백엔드 경력 개발자')
  await expect(edit.getByRole('button', { name: '다시 추출' })).toBeDisabled()

  await edit.getByRole('button', { name: '삭제', exact: true }).click()
  const confirm = page.getByRole('dialog', { name: '공고를 삭제할까요?' })
  await confirm.getByRole('button', { name: '취소' }).click()
  await expect(edit.getByLabel(/^제목/)).toHaveValue('백엔드 경력 개발자')

  await edit.getByRole('button', { name: '삭제', exact: true }).click()
  await confirm.getByRole('button', { name: '삭제', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('link', { name: '백엔드 신입 개발자' })).toHaveCount(0)
})

test('추출 검수는 공고별 상자에 줄로 보이고, 승인한 줄만 빠진다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/requirements')
  const box = page.getByRole('region', { name: '백엔드 신입 개발자 검수 항목' })
  await expect(box.locator('li')).toHaveCount(2)
  await expect(box.getByText('역량 REST API 설계 · 기술 Spring · 필수')).toBeVisible()
  await box.getByRole('button', { name: '승인', exact: true }).first().click()
  await expect(box.locator('li')).toHaveCount(1)
  await expect(page.getByRole('button', { name: '대기 2' })).toBeVisible()
})

test('멘토는 회원 표에서 지정하고, 신청 화면은 없다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/users')
  await expect(page.getByText('구글 계정')).toBeVisible()
  await expect(page.getByText('멘토 신청')).toHaveCount(0)
  await page.getByRole('button', { name: '민지 멘토 지정' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '지정하기' }).click()
  await expect(page.getByRole('button', { name: '민지 멘토 해제' })).toBeVisible()
})
