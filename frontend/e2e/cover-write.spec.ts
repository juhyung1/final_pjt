import { expect, test, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'

// 자소서 쓰기 C안(12/23): 왼쪽 글 한 장, 오른쪽 칸에는 지금 할 일 하나, 훑어볼 것은 글 아래 가로. 첨삭은 글 위 형광펜과 카드로 하나씩 처리한다.
const FIRST = '서버를 직접 만들고 배포했어요.'
const SECOND = '팀원과 함께 운영했어요.'
const side = (page: Page) => page.getByRole('region', { name: '첨삭', exact: true })
const paper = (page: Page) => page.getByRole('region', { name: '초안', exact: true })
const marked = (page: Page) => paper(page).getByLabel('내 글')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.beforeEach(async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings/1/cover-letter')
})

async function review(page: Page) {
  await page.getByRole('textbox', { name: '문항' }).fill('지원 동기')
  await page.getByRole('textbox', { name: '초안 글' }).fill(`${FIRST} ${SECOND}`)
  await button(page, '첨삭 받기').click()
  await expect(button(page, '짚은 문장 3')).toBeVisible({ timeout: 15_000 })
}

test('첨삭: 근거 부족을 넘기고 제안을 적용하면 남은 건수와 형광펜이 바뀐다', async ({ page }) => {
  await review(page)
  await button(page, '짚은 문장 3').click()
  await expect(side(page)).toContainText('첨삭 3건 중 3건 남음')
  await expect(side(page)).toContainText('근거 부족')
  await expect(side(page).getByRole('link', { name: '경험 보기' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '공고 요구 중 글에 없는 것' })).toBeVisible()

  // 형광펜을 누르면 다른 탭을 보고 있어도 그 문장의 카드가 열린다
  await button(page, '보완 질문 2').click()
  await marked(page)
    .getByRole('button', { name: /고칠 제안/ })
    .click()
  await expect(side(page)).toContainText('바꾸면')
  await button(page, '적용').click()
  await expect(side(page)).toContainText('3건 중 2건 남음')
  await expect(marked(page).locator('mark:not([role])')).toContainText('결과를 수치로 확인했습니다')

  // 문장을 짚지 않은 제안은 적용 버튼이 없다
  await expect(side(page)).toContainText('직접 고치기')
  await expect(button(page, '적용')).toHaveCount(0)
  await button(page, '무시').click()
  await button(page, '넘기기').click()
  await expect(side(page)).toContainText('모두 확인했어요')
})

test('처음과 비교: 되돌린 뒤 버전 기록에서 고친 글로 돌아온다', async ({ page }) => {
  await review(page)
  await marked(page)
    .getByRole('button', { name: /고칠 제안/ })
    .click()
  await button(page, '적용').click()
  await button(page, '처음과 비교').click()
  const after = page.getByRole('region', { name: '고친 글', exact: true })
  await expect(after).toContainText('결과를 수치로 확인했습니다')
  await button(page, '처음 글로 되돌리기').click()
  await expect(after).not.toContainText('결과를 수치로 확인했습니다')
  await expect(button(page, '짚은 문장 3')).toBeVisible()
  await button(page, '고친 글 1 버전으로 되돌리기').click()
  await expect(after).toContainText('결과를 수치로 확인했습니다')
})

test('직접 고치기: 고치기 전에는 첨삭으로 돌아올 수 있고, 고치면 첨삭을 지운다', async ({
  page,
}) => {
  await review(page)
  await button(page, '직접 고치기').click()
  const text = page.getByRole('textbox', { name: '초안 글' })
  await expect(text).toBeFocused()
  await expect(page.getByText('글을 고치면 지금 첨삭은 지워져요', { exact: false })).toBeVisible()
  await button(page, '첨삭 보기').click()
  await expect(marked(page)).toBeVisible()
  await button(page, '직접 고치기').click()
  await text.fill('새로 쓴 글이에요.')
  await expect(button(page, '첨삭 보기')).toHaveCount(0)
  await expect(button(page, '첨삭 받기')).toBeEnabled()
})

test('글의 구조: 보완 질문에 답하면 다시 쓴 글을 확인한 뒤 바꾸고, 처음 글로 되돌린다', async ({
  page,
}) => {
  await review(page)
  const guide = page.getByRole('region', { name: '글의 구조' })
  const panel = side(page)
  await expect(guide).toContainText('6개 중 2개를 보완하면 좋아요')
  await expect(button(page, '답변을 넣어 다시 쓰기')).toBeDisabled()
  // 답변 칸이 무엇을 적으면 좋은지 알려 준다
  await expect(panel.getByPlaceholder('무엇이 얼마나 문제였는지', { exact: false })).toBeVisible()
  // 질문은 하나씩 보이고, 다음을 누르면 바로 적을 수 있다. 글의 구조에서 골라도 열린다
  await expect(panel.getByRole('textbox')).toHaveCount(1)
  await button(page, '다음 질문').click()
  await expect(panel.getByPlaceholder('전 → 후 값과 잰 방법', { exact: false })).toBeFocused()
  await button(page, '짚은 문장 3').click()
  await guide.getByRole('button', { name: /상황과 역할/ }).click()
  await expect(panel.getByText('질문 1 / 2')).toBeVisible()
  await expect(panel.getByRole('textbox')).toBeFocused()
  await guide.getByRole('button', { name: /결과와 근거/ }).click()
  await panel
    .getByLabel('전과 후가 어떻게 달라졌고 무엇으로 확인했나요?')
    .fill('응답 시간을 재서 확인했어요.')
  await expect(guide.getByRole('button', { name: /결과와 근거/ })).toContainText('답함')
  await button(page, '답변 1개를 넣어 다시 쓰기').click()

  const rewritten = page.getByRole('region', { name: '다시 쓴 글', exact: true })
  await expect(rewritten).toContainText('응답 시간을 재서 확인했어요.', { timeout: 15_000 })
  // 확인하기 전에는 내 글이 그대로다
  await expect(page.getByRole('region', { name: '지금 내 글', exact: true })).not.toContainText(
    '응답 시간을 재서 확인했어요.',
  )
  await expect(rewritten).toBeInViewport()
  await button(page, '이 글로 바꾸기').click()
  await expect(rewritten).toBeHidden()
  const after = page.getByRole('region', { name: '고친 글', exact: true })
  await expect(after).toContainText('응답 시간을 재서 확인했어요.')
  // 진단과 짚은 문장은 바꾸기 전 글의 것이라 사라지고, 다시 첨삭을 받을 수 있다
  await expect(panel).toContainText('답변을 넣은 글로 바꿨어요')
  await expect(guide).toBeHidden()
  await expect(button(page, '짚은 문장 3')).toHaveCount(0)
  await expect(button(page, '다시 첨삭 받기')).toBeEnabled()
  await button(page, '처음 글로 되돌리기').click()
  await expect(after).not.toContainText('응답 시간을 재서 확인했어요.')
  await expect(panel.getByLabel('전과 후가 어떻게 달라졌고 무엇으로 확인했나요?')).toHaveValue(
    '응답 시간을 재서 확인했어요.',
  )
})

test('쓰는 상태: 경험을 끄고, 공고 바꾸기 칸을 연다', async ({ page }) => {
  const picker = page.getByRole('group', { name: '사용할 경험' })
  const first = picker.getByRole('checkbox').first()
  await expect(first).toBeChecked()
  await picker.locator('label').first().click()
  await expect(first).not.toBeChecked()
  await expect(page.getByLabel('지원 공고')).toBeHidden()
  await button(page, '공고 바꾸기').click()
  await expect(page.getByLabel('지원 공고')).toBeVisible()
  await expect(page.getByText('연락처는 쓰지 마세요', { exact: false })).toBeVisible()
})

test('배치: 오른쪽 칸은 안쪽 스크롤 없이 한 화면에 끝난다', async ({ page, isMobile }) => {
  test.skip(isMobile, '좁은 화면은 한 줄로 쌓는다')
  await page.setViewportSize({ width: 1440, height: 900 })
  const expectFits = async () => {
    const box = await side(page).evaluate((el) => ({
      bottom: el.getBoundingClientRect().bottom + window.scrollY,
      scrolls: [...el.querySelectorAll('*')].filter(
        (e) =>
          e.tagName !== 'TEXTAREA' &&
          ['auto', 'scroll'].includes(getComputedStyle(e).overflowY) &&
          e.scrollHeight > e.clientHeight + 1,
      ).length,
    }))
    expect(box.bottom).toBeLessThanOrEqual(900)
    expect(box.scrolls).toBe(0)
  }
  await expectFits()
  await review(page)
  await expectFits()
  await button(page, '짚은 문장 3').click()
  await expectFits()
})
