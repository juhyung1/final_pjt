import { expect, test } from '@playwright/test'
import { loginAs } from './helpers'

// 화면 정리 5: 게시판 검색 범위, 실시간 공고 지역 칸, 진행 기록 그래프.

test('게시판 검색 범위를 제목이나 내용으로 바꿀 수 있고, 고른 범위가 조건에 적힌다', async ({
  page,
}) => {
  await loginAs(page, '/community')
  const scope = page.getByLabel('검색 범위')
  await expect(scope).toHaveValue('title_body')
  await page.getByRole('combobox', { name: '게시글 검색' }).fill('실험')
  await page.getByRole('button', { name: '검색', exact: true }).click()
  await expect(page).toHaveURL(/keyword=/)
  await scope.selectOption({ label: '제목' })
  await expect(page).toHaveURL(/searchIn=title/)
  await expect(page.getByText('제목: "실험"')).toBeVisible()
  await scope.selectOption({ label: '내용' })
  await expect(page).toHaveURL(/searchIn=body/)
  await expect(page.getByText('내용: "실험"')).toBeVisible()
  await scope.selectOption({ label: '제목+내용' })
  await expect(page).not.toHaveURL(/searchIn/)
})

test('실시간 공고 지역은 여러 곳을 고르고 "전국"으로 한 번에 푼다', async ({ page }, info) => {
  await loginAs(page, '/postings?tab=live')
  if (info.project.name !== 'desktop')
    await page.getByRole('button', { name: /^필터/ }).first().click()
  const filter = page.getByRole('form', { name: '실시간 공고 필터' })
  const all = filter.getByRole('button', { name: '전국' })
  await expect(all).toHaveAttribute('aria-pressed', 'true')
  for (const name of [/^서울 \d+건/, /^부산 \d+건/]) {
    await filter.getByRole('button', { name }).click()
    await expect(filter.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')
  }
  await expect(all).toHaveAttribute('aria-pressed', 'false')
  await all.click()
  await expect(page).not.toHaveURL(/region=/)
  await expect(all).toHaveAttribute('aria-pressed', 'true')
})

test('진행 기록은 가장 최근 날짜를 고른 채 열리고, 막대를 누르면 그날로 바뀐다', async ({
  page,
}) => {
  await loginAs(page, '/analysis/progress')
  const bars = page.getByRole('group', { name: '진행 그래프' }).getByRole('button')
  await expect(bars.last()).toHaveAttribute('aria-pressed', 'true')
  await bars.first().click()
  await expect(bars.first()).toHaveAttribute('aria-pressed', 'true')
  await expect(bars.last()).toHaveAttribute('aria-pressed', 'false')
  await bars.last().press('Enter')
  await expect(bars.last()).toHaveAttribute('aria-pressed', 'true')
  await bars.first().press('Space')
  await expect(bars.first()).toHaveAttribute('aria-pressed', 'true')
})

test('진행 기록 두 탭은 날짜마다 떨어진 막대이고, 값은 그날 것만 적으며 겹치지 않는다', async ({
  page,
}) => {
  // mock 경험 기록은 하루 1건씩이라, 11월 25일 기록을 28일로 옮겨 같은 날 2건인 날짜를 만든다
  await page.route('**/src/api/mock/experiences.js*', async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    await route.fulfill({ response, body: body.replace(/2026-11-25/g, '2026-11-28') })
  })
  await loginAs(page, '/analysis/progress')
  const chart = page.getByRole('group', { name: '진행 그래프' })
  // 값은 그날 남긴 건수다. 앞 날짜의 기록은 더하지 않는다.
  await expect(chart.getByRole('button', { name: '11월 28일 2건 선택' })).toBeVisible()
  await expect(chart.getByRole('button', { name: '11월 18일 1건 선택' })).toBeVisible()

  const expectSeparateBars = async (unit: string) => {
    const buttons = chart.getByRole('button')
    await expect(buttons.first()).toHaveAttribute('aria-label', new RegExp(`${unit} 선택$`))
    await expect(chart.locator('circle')).toHaveCount(0)
    await expect(chart.locator('path')).toHaveCount(await buttons.count())
    // 막대·누르는 영역·그래프의 글자가 서로 겹치거나 상자를 벗어나지 않는다
    const problems = await chart.evaluate((svg: SVGSVGElement) => {
      const overlaps = (selector: string) => {
        const boxes = [...svg.querySelectorAll(selector)].map((el) => el.getBoundingClientRect())
        return boxes.flatMap((a, i) =>
          boxes
            .slice(i + 1)
            .filter(
              (b) =>
                a.left < b.right - 0.5 &&
                b.left < a.right - 0.5 &&
                a.top < b.bottom - 0.5 &&
                b.top < a.bottom - 0.5,
            )
            .map(() => selector),
        )
      }
      const frame = svg.getBoundingClientRect()
      const outside = [...svg.querySelectorAll('text, path, rect')].filter((el) => {
        const r = el.getBoundingClientRect()
        return r.left < frame.left || r.right > frame.right || r.bottom > frame.bottom
      })
      return [...overlaps('path'), ...overlaps('rect'), ...overlaps('text'), ...outside.map(String)]
    })
    expect(problems).toEqual([])
  }

  await expectSeparateBars('건')
  await page.getByRole('tab', { name: '하고 싶은 일' }).click()
  await expectSeparateBars('점')
})
