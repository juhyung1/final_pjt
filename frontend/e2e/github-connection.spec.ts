import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

// GitHub 승인 뒤 서버가 돌려보내는 결과 쿼리(/github?result=error&reason=…)의 안내. 실제 GitHub 는 거치지 않는다(mock 모드).

test('다른 회원에 연결된 GitHub 계정이면 해결 방법을 안내하고 주소에서 결과를 지운다', async ({
  page,
}) => {
  await loginAs(page, '/github')
  await page.goto('/github?result=error&reason=ACCOUNT_IN_USE')
  const notice = page.getByText('이 GitHub 계정은 다른 회원에 연결되어 있어요.')
  await expect(notice).toBeVisible()
  await expect(notice).toContainText('그 계정에서 연결을 해제한 뒤 다시 시도해 주세요.')
  await expect(page).toHaveURL(/\/github$/)
  // 문구가 길어져도 좁은 화면에서 가로로 넘치지 않는다
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})
