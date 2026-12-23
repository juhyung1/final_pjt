import { expect, type Page } from '@playwright/test'

// helpers.ts 에 두면 이 파일을 쓰지 않는 테스트까지 모두 다시 돌아 CI 제한 시간(20분)을 넘긴다.
/** 경험 작성 화면의 다음 단계로 간다(한 일 → 역량 → 체크아웃). */
export async function nextRecordStep(page: Page, label: '역량' | '체크아웃') {
  await page.getByRole('button', { name: '다음', exact: true }).click()
  const steps = page.getByRole('list', { name: '작성 단계' })
  await expect(steps.locator('[aria-current=step]')).toContainText(label)
}
