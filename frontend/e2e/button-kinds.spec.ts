import { expect, test } from '@playwright/test'
import { login, openScreen } from './helpers'

// 버튼 종류(12/22): 새로 쓰기 버튼은 어느 화면에서나 같은 모양이고, 12/23 부터 앞에 같은 "+" 아이콘이 붙는다.
test('글쓰기·기록 작성·일정 추가·공고 등록·직접 작성 버튼은 모양과 "+"가 같다', async ({
  page,
  isMobile,
}) => {
  await login(page)
  const shapes: string[] = []
  const heights: Record<string, string> = {}
  for (const [path, name] of [
    ['/experiences', '기록 작성'],
    ['/community', '글쓰기'],
    ['/schedules', '일정 추가'],
    ['/admin/postings', '공고 등록'],
    ['/experiments', '직접 작성하기'],
  ]) {
    await openScreen(page, path)
    const button = page
      .locator('main')
      .getByRole('link', { name, exact: true })
      .or(page.locator('main').getByRole('button', { name, exact: true }))
      .first()
    await expect(button).toBeVisible()
    await expect(button.locator('svg')).toHaveCount(1)
    await expect(button.locator('svg path')).toHaveAttribute('d', 'M8 3V13M3 8H13')
    shapes.push(
      await button.evaluate((el) => {
        const s = getComputedStyle(el)
        return [s.backgroundColor, s.borderRadius, s.fontSize].join('|')
      }),
    )
    heights[path] = await button.evaluate((el) => getComputedStyle(el).height)
  }
  expect(new Set(shapes).size).toBe(1)
  // 12/24 사용자 결정: 넓은 화면의 내 실험만 상태 탭 줄에 놓여, 아래 선에 닿지 않게 34px 로 줄인다.
  const { '/experiments': labHeight, ...rest } = heights
  expect(new Set(Object.values(rest)).size).toBe(1)
  expect(labHeight).toBe(isMobile ? rest['/experiences'] : '34px')
})

// 12/23 사용자 결정: "+" 뒤에 글을 넣지 않는다. 뜻은 말풍선과 낭독기 이름으로 알려 준다.
test('"+" 버튼은 글자 없이 동그랗고, 키보드로 고르면 이름이 말풍선으로 뜬다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/shares')
  const button = page.locator('main').getByRole('button', { name: '새 링크', exact: true })
  await expect(button).toBeVisible()
  expect((await button.innerText()).trim()).toBe('')
  const box = (await button.boundingBox())!
  expect(Math.abs(box.width - box.height)).toBeLessThan(1)

  await page.locator('main h1').focus()
  await page.keyboard.press('Tab')
  await expect(button).toBeFocused()
  const tip = page.getByRole('tooltip')
  await expect(tip).toHaveText('새 링크')
  // 말풍선이 버튼 가까이에 뜬다(감싼 상자 때문에 화면 왼쪽 위로 가지 않는다)
  const tipBox = (await tip.boundingBox())!
  expect(tipBox.x + tipBox.width).toBeGreaterThan(box.x)
  expect(tipBox.y + tipBox.height).toBeGreaterThan(box.y - 60)
  expect(tipBox.x + tipBox.width).toBeLessThanOrEqual(page.viewportSize()!.width)
})
