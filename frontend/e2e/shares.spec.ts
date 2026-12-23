import { expect, test, type Page } from '@playwright/test'
import { loginAs } from './helpers'

// 공유 관리·공유받은 화면(12/23 디자인 v2). mock 서버만 쓴다(새로고침하면 처음 상태라 화면 안에서 이동한다).

async function noOverflow(page: Page) {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(over).toBeLessThanOrEqual(0)
}

/** 최근 30일 분석을 만들고 공유 링크 주소를 받는다. */
async function makeShare(page: Page, includeExperiences: boolean): Promise<string> {
  return page.evaluate(async (include) => {
    const http = (await import('/src/api/http.ts' as string)).default
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toLocaleDateString('sv-SE')
    const { data: analysis } = await http.post('/analyses', {
      periodStart: day(29),
      periodEnd: day(0),
    })
    const score =
      analysis.scores.find((s: { quadrant: string | null }) => s.quadrant) ?? analysis.scores[0]
    const { data } = await http.post('/shares', {
      analysisId: analysis.id,
      jobRoleId: score.jobRoleId,
      includeExperiences: include,
      showNickname: true,
      expiresInDays: 7,
    })
    return data.sharePath
  }, includeExperiences)
}

const go = (page: Page, path: string) =>
  page.evaluate(async (to) => {
    const { default: router } = await import('/src/router/index.ts' as string)
    await router.push(to)
  }, path)

test('공유 관리: 분석이 없으면 분석하러 가라고 안내한다', async ({ page }) => {
  await loginAs(page, '/shares')
  await page.getByRole('button', { name: '새 링크' }).click()
  await expect(page.getByText('공유할 직무 분석이 아직 없어요.')).toBeVisible()
  await expect(page.getByRole('link', { name: '분석하러 가기' })).toHaveAttribute(
    'href',
    '/analysis',
  )
})

test('공유 관리: 새 링크를 만들면 목록에 한 줄로 더해진다', async ({ page }) => {
  await loginAs(page, '/analysis')
  await makeShare(page, false)
  await go(page, '/shares')
  const rows = page.getByRole('main').getByRole('listitem')
  await expect(rows).toHaveCount(1)
  await noOverflow(page)
  await page.getByRole('button', { name: '새 링크' }).click()
  const dialog = page.getByRole('dialog', { name: '멘토에게 공유' })
  await dialog.getByRole('button', { name: '링크 만들기' }).click()
  await expect(dialog.getByRole('textbox', { name: '공유 링크' })).toBeVisible()
  await dialog.getByRole('button', { name: '닫기', exact: true }).last().click()
  await expect(rows).toHaveCount(2)
})

test('공유 관리: 줄 버튼은 한 줄로 이어지고, 연장 기간도 같은 크기로 넘치지 않는다', async ({
  page,
}) => {
  await loginAs(page, '/analysis')
  await makeShare(page, false)
  await go(page, '/shares')
  const row = page.getByRole('main').getByRole('listitem')
  await expect(row).toHaveCount(1)
  const boxes = async (group: string) =>
    row
      .getByRole('group', { name: new RegExp(group) })
      .getByRole('button')
      .evaluateAll((els) =>
        els.map((el) => {
          const { top, left, right, height } = el.getBoundingClientRect()
          return { top, left, right, height }
        }),
      )
  const actions = await boxes('링크 관리$')
  expect(actions).toHaveLength(4)
  for (const [i, box] of actions.entries()) {
    expect(box.top).toBeCloseTo(actions[0]!.top, 0)
    if (i) expect(box.left - actions[i - 1]!.right).toBeLessThanOrEqual(1.5)
  }
  await row.getByRole('button', { name: '연장', exact: true }).click()
  const days = await boxes('연장 기간$')
  expect(days[0]!.height).toBeCloseTo(actions[0]!.height, 0)
  await noOverflow(page)
})

test('공유받은 화면: 4분면 점은 누를 수 없고, 두 축과 근거 경험을 보인다', async ({ page }) => {
  await loginAs(page, '/analysis')
  await go(page, await makeShare(page, true))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/님의 .+ 분석\s*$/)
  await expect(page.getByText('읽기 전용')).toBeVisible()
  await expect(page.getByRole('heading', { name: '근거가 된 경험' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'fitroute로 나도 만들어 보기' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('button')).toHaveCount(0)
  await noOverflow(page)
})
