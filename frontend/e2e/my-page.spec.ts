import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 마이페이지 틀(12/23): 왼쪽 내 정보 상자 + 오른쪽 밑줄 탭. 휴대폰에는 내 정보 상자가 없다. 알림 탭도 여기서 본다.
test('내 정보 상자: 이름을 누르면 설정으로 가고, 관심 직무를 저장하면 바로 바뀐다', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, '휴대폰에는 내 정보 상자가 없다')
  await loginAs(page, '/me?tab=roles')
  const box = page.getByRole('complementary', { name: '내 정보' })
  await expect(box.getByRole('link', { name: '관심 직무 고르기' })).toBeVisible()
  await page.locator('main').getByText('백엔드 개발자', { exact: true }).click()
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(box.getByText('백엔드 개발자')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  const account = box.getByRole('link').first()
  await account.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('tooltip').filter({ hasText: '계정 관리' })).toBeVisible()
  await account.click()
  await expect(page).toHaveURL(/\/settings$/)
})

test('활동 요약 탭: 남은 AI 횟수가 맨 위에 있고, 작은 잔디와 최근 경험이 보이고 공개 프로필로 간다', async ({
  page,
}) => {
  await loginAs(page, '/me')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('활동 요약')
  const grass = page.getByRole('group', { name: '날짜별 기록 수' })
  await expect(grass).toBeVisible()
  const quota = page
    .locator('main')
    .getByText(/AI.*회/)
    .first()
  await expect(quota).toBeVisible()
  const grassBox = (await grass.boundingBox())!
  expect((await quota.boundingBox())!.y).toBeLessThan(grassBox.y)
  expect(grassBox.height).toBeLessThan(150)
  await expect(
    page.getByRole('region', { name: '최근 경험' }).getByRole('listitem').first(),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.getByRole('link', { name: '내 공개 프로필 보기' }).click()
  await expect(page).toHaveURL(/\/users\/\d+$/)
})

test('기록 백업: 직무 희망 카드로 가는 버튼과 CSV 내려받기가 있다', async ({ page }) => {
  await loginAs(page, '/me?tab=backup')
  const backup = page.getByRole('region', { name: '기록 백업' })
  await expect(backup.getByRole('button', { name: '내려받기' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await backup.getByRole('link', { name: '카드 인쇄·저장하러 가기' }).click()
  await expect(page).toHaveURL(/\/cards/)
})

test('알림: 안 읽음 탭에는 안 읽은 것만 있고, 모두 읽으면 빈다', async ({ page }) => {
  await loginAs(page, '/notifications')
  const rows = page.locator('main li')
  await expect(rows.first()).toBeVisible()
  const all = await rows.count()
  await page.getByRole('group', { name: '알림 보기' }).getByRole('button').last().click()
  await expect(page).toHaveURL(/tab=unread/)
  const dots = page.locator('main').getByRole('img', { name: '안 읽음' })
  await expect.poll(() => rows.count()).toBeLessThan(all)
  expect(await dots.count()).toBe(await rows.count())
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: '모두 읽음' }).click()
  await expect(page.getByText('안 읽은 알림이 없어요.')).toBeVisible()
})
