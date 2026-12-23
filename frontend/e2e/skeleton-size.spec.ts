import { expect, test, type Page } from '@playwright/test'
import { login, loginAs, openScreen } from './helpers'

// 불러오는 동안의 스켈레톤은 실제 상자와 자리·크기가 같아야 한다(내용이 나타날 때 화면이 튀지 않게).
// 카드의 여백·줄 수를 바꾸면 여기서 어긋난 값이 나온다. 그 화면의 스켈레톤 높이(size-class·item-class)를 같이 고친다.

/** GET 응답을 붙잡아 둔다. release 하면 한꺼번에 돌려준다. 화면이 실제로 쓰는 http 를 찾아 감싼다(주소에 ?t= 가 붙을 수 있다). */
async function holdResponses(page: Page) {
  await page.evaluate(async () => {
    const url = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => name.includes('/src/api/http.ts'))
      .pop()
    if (!url) throw new Error('http.ts 를 찾지 못했어요')
    const { default: http } = await import(url)
    const send = http.defaults.adapter
    const gate = new Promise<void>((resolve) => {
      ;(window as unknown as { releaseResponses: () => void }).releaseResponses = resolve
    })
    http.defaults.adapter = async (config: { method?: string }) => {
      if (config.method === 'get') await gate
      return send(config)
    }
  })
}
const release = (page: Page) =>
  page.evaluate(() => (window as unknown as { releaseResponses: () => void }).releaseResponses())

/** 새로고침 없이 화면을 옮긴다(새로고침하면 전체 로딩이 덮어 스켈레톤이 보이지 않는다). */
const moveTo = (page: Page, path: string) =>
  page.evaluate((to) => {
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: {
        config: { globalProperties: { $router: { push: (path: string) => Promise<unknown> } } }
      }
    }
    return root.__vue_app__.config.globalProperties.$router.push(to).then(() => undefined)
  }, path)

interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** 테두리 있는 상자 중 가장 바깥 것만 위에서부터 잰다. skeleton 이면 스켈레톤 상자만 본다. */
const measure = (page: Page, skeleton: boolean): Promise<Box[]> =>
  page.evaluate((onlySkeleton) => {
    const main = document.querySelector('main') as HTMLElement
    const isBox = (el: Element) => {
      const style = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      const isFramed =
        parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderTopLeftRadius) > 0
      return (
        (isFramed || el.classList.contains('bg-ink')) &&
        rect.height > 30 &&
        rect.width > 150 &&
        !['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A'].includes(el.tagName)
      )
    }
    return [...main.querySelectorAll('*')]
      .filter(isBox)
      .filter((el) => {
        for (let up = el.parentElement; up && up !== main; up = up.parentElement)
          if (isBox(up)) return false
        return true
      })
      .filter((el) => !onlySkeleton || el.classList.contains('skeleton-dots'))
      .map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return { x, y: y + window.scrollY, width, height }
      })
  }, skeleton)

const text = (b: Box) => [b.x, b.y, b.width, b.height].map(Math.round).join(',')

// 폭과 왼쪽 자리는 배치가 같으면 정확히 같다. 위쪽 자리·높이는 글이 몇 줄로 접히느냐에 따라 달라서 여유를 둔다.
// PC 는 거의 접히지 않아 좁게 본다(공고 카드 112 ↔ 144 같은 어긋남을 잡아야 한다). 휴대폰은 한두 줄 차이를 받아 준다.
const SLACK = { desktop: 16, mobile: 48 }

// first: 맞춰 볼 상자 수. 개수가 데이터마다 다른 목록은 첫 상자만, 홈은 늘 있는 위쪽 상자만 본다.
const SCREENS: { name: string; path: string; first: number; slack?: number }[] = [
  { name: '홈', path: '/', first: 3 },
  { name: '경험 목록', path: '/experiences', first: 1 },
  { name: '경험 상세', path: '/experiences/1', first: 5 },
  { name: '실험 목록', path: '/experiments', first: 1 },
  { name: '실험 상세', path: '/experiments/1', first: 2 },
  { name: '전후 비교', path: '/experiments/3/compare', first: 2 },
  { name: '운영 대시보드', path: '/admin/dashboard', first: 3 },
  { name: '운영 공고', path: '/admin/postings', first: 1 },
  { name: '운영 회원', path: '/admin/users', first: 1 },
  { name: '챌린지 상세', path: '/experiments/challenges/1', first: 3 },
  // 카드마다 소개 글 줄 수가 달라 PC 에서도 273~328 로 벌어진다
  { name: '챌린지 목록', path: '/experiments/challenges', first: 1, slack: 40 },
  { name: '직무 비교', path: '/jobs', first: 2 },
  { name: '직무 상세', path: '/jobs/1', first: 4 },
  { name: '경험 공백', path: '/jobs/1/gap', first: 3 },
  { name: '공고 검색', path: '/postings', first: 1 },
  { name: '실시간 공고', path: '/postings?tab=live', first: 1 },
  // 둘째 상자(초안)는 좁은 화면에서 폭이 글자 너비를 따라가 글꼴이 다른 PC·CI 에서 344~358 로 달라진다
  { name: '자소서 쓰기', path: '/postings/1/cover-letter', first: 1 },
  { name: '사용자 프로필', path: '/users/3', first: 3 },
]

for (const { name, path, first, slack: own } of SCREENS) {
  test(`${name}: 스켈레톤이 실제 상자와 같은 자리·크기로 보인다`, async ({ page, isMobile }) => {
    const slack = isMobile ? SLACK.mobile : (own ?? SLACK.desktop)
    if (path.startsWith('/admin')) {
      await login(page)
      await openScreen(page, '/settings')
    } else await loginAs(page, '/settings')
    await holdResponses(page)
    await moveTo(page, path)
    const dots = page.locator('main .skeleton-dots').filter({ visible: true })
    await expect(dots.first()).toBeVisible()
    await expect.poll(async () => (await measure(page, true)).length).toBeGreaterThanOrEqual(first)
    const skeletons = (await measure(page, true)).slice(0, first)

    await release(page)
    await expect(dots).toHaveCount(0)
    // 내용이 나타나는 움직임이 끝나 자리가 정해진 뒤에 견준다
    await expect(async () => {
      const boxes = await measure(page, false)
      for (const s of skeletons) {
        const same = boxes.some(
          (b) =>
            Math.abs(b.x - s.x) <= 2 &&
            Math.abs(b.width - s.width) <= 2 &&
            Math.abs(b.y - s.y) <= slack &&
            Math.abs(b.height - s.height) <= slack,
        )
        expect(
          same,
          `스켈레톤 ${text(s)} 와 맞는 상자가 없다. 실제: ${boxes.map(text).join(' | ')}`,
        ).toBe(true)
      }
    }).toPass({ timeout: 5000 })
  })
}
