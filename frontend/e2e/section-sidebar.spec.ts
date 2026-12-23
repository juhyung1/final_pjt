import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 왼쪽 사이드바(12/22): 상단 세부 메뉴와 같은 목록이고, 누른 이름이 화면 제목과 같다.
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1100
const title = (page: Page) => page.getByRole('heading', { level: 1 })

const SECTIONS: [string, string, string[]][] = [
  ['/experiences', '경험 기록', ['경험 목록', '새 경험 기록', '진행 기록']],
  ['/analysis', '직무 분석', ['내 직무 분석', '직무 목록·비교', '직무 희망 카드', '공유 관리']],
  ['/experiments', '실험실', ['내 실험', '실험 제안', '챌린지']],
  ['/postings', '채용 공고', ['등록 공고', '실시간 공고', '관심 공고', '자소서', '지원 관리']],
  ['/community', '커뮤니티', ['실험 후기', '멘토 Q&A', '자유 게시판', '팀 모집', '내 팀']],
]

for (const [path, menu, names] of SECTIONS) {
  test(`${menu}: 사이드바에서 누른 이름이 화면 제목이 된다`, async ({ page }) => {
    test.skip(!isWide(page), '사이드바는 1100px 부터 보인다')
    await loginAs(page, path)
    const sidebar = page.getByRole('navigation', { name: `${menu} 메뉴` })
    await expect(sidebar.getByRole('link')).toHaveText(names)
    for (const name of names) {
      const link = sidebar.getByRole('link', { name, exact: true })
      await link.click()
      await expect(title(page)).toHaveText(name)
      await expect(link).toHaveAttribute('aria-current', 'page')
      await expect(sidebar.locator('[aria-current="page"]')).toHaveCount(1)
      await expectNoHorizontalOverflow(page)
    }
  })
}

test('내 관심 공고는 공고 목록 오른쪽에 있다', async ({ page }) => {
  test.skip(!isWide(page), '좁은 화면은 위아래로 쌓인다')
  await loginAs(page, '/postings')
  const list = (await page.locator('main article').first().boundingBox())!
  const scraps = (await page.getByRole('heading', { name: '내 관심 공고' }).first().boundingBox())!
  expect(scraps.x).toBeGreaterThanOrEqual(list.x + list.width)
})

test('커뮤니티 활동·GitHub 연결은 마이페이지 탭에서 가고, 내 정보 상자(휴대폰 제외)와 탭이 그대로 남는다', async ({
  page,
  isMobile,
}) => {
  await loginAs(page, '/me')
  const nav = page.getByRole('navigation', { name: '마이페이지 메뉴' })
  await expect(nav.getByRole('link', { name: '내 팀', exact: true })).toHaveCount(0)
  for (const name of ['커뮤니티 활동', 'GitHub 연결']) {
    const link = nav.getByRole('link', { name, exact: true })
    await link.click()
    await expect(title(page)).toHaveText(name)
    await expect(link).toHaveAttribute('aria-current', 'page')
    await expect(link).toBeInViewport({ ratio: 0.9 })
    await expect(page.getByRole('complementary', { name: '내 정보' })).toBeVisible({
      visible: !isMobile,
    })
    await expectNoHorizontalOverflow(page)
  }
})

test('설정은 톱니바퀴(좁은 화면은 전체 메뉴)로 가고, 고른 항목만 한 블록에 보인다', async ({
  page,
}) => {
  await loginAs(page, '/experiences')
  if (isWide(page)) await page.locator('header').getByRole('link', { name: '설정' }).click()
  else {
    await page.getByRole('button', { name: '메뉴', exact: true }).click()
    await page.locator('#gnb').getByRole('link', { name: '설정', exact: true }).click()
  }
  await expect(title(page)).toHaveText('설정')
  const nav = page.getByRole('navigation', { name: '설정 메뉴' })
  for (const name of ['비밀번호', '계정 관리', '개인정보']) {
    await nav.getByRole('link', { name, exact: true }).click()
    await expect(page.locator('main').getByRole('heading', { level: 2 })).toHaveText([name])
  }
  await expectNoHorizontalOverflow(page)
})
