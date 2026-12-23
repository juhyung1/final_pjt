import { expect, test, type Locator, type Page } from '@playwright/test'
import { login, loginAs, openScreen } from './helpers'

// 불러오는 동안의 스켈레톤은 실제 상자와 자리·크기가 같아야 한다(내용이 나타날 때 화면이 튀지 않게).
// 카드의 여백·줄 수를 바꾸면 여기서 어긋난 값이 나온다. 그 화면의 스켈레톤 높이(size-class·item-class)를 같이 고친다.

/** 화면이 실제로 쓰는 http 모듈의 주소(주소에 ?t= 가 붙을 수 있다). */
const httpUrl = (page: Page) =>
  page.evaluate(() => {
    const url = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => name.includes('/src/api/http.ts'))
      .pop()
    if (!url) throw new Error('http.ts 를 찾지 못했어요')
    return url
  })

/** GET 응답을 붙잡아 둔다. release 하면 한꺼번에 돌려준다. prefix 를 주면 그 주소로 시작하는 요청만 붙잡는다. */
async function holdResponses(page: Page, prefix = '') {
  await page.evaluate(
    async ({ src, prefix }) => {
      const { default: http } = await import(src)
      const send = http.defaults.adapter
      const gate = new Promise<void>((resolve) => {
        ;(window as unknown as { releaseResponses: () => void }).releaseResponses = resolve
      })
      http.defaults.adapter = async (config: { method?: string; url?: string }) => {
        if (config.method === 'get' && (config.url ?? '').startsWith(prefix)) await gate
        return send(config)
      }
    },
    { src: await httpUrl(page), prefix },
  )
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

/** 테두리 있는 상자 중 가장 바깥 것만 위에서부터 잰다. skeleton 이면 스켈레톤 상자만, framed 까지 주면 틀·이름은 보이고 안에 점 무늬가 든 상자도 본다. */
const measure = (page: Page, skeleton: boolean, framed = false): Promise<Box[]> =>
  page.evaluate(
    ({ onlySkeleton, withFrames }) => {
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
        .filter(
          (el) =>
            !onlySkeleton ||
            el.classList.contains('skeleton-dots') ||
            (withFrames && el.querySelector('.skeleton-dots')),
        )
        .map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect()
          return { x, y: y + window.scrollY, width, height }
        })
    },
    { onlySkeleton: skeleton, withFrames: framed },
  )

/** mock 에 요청해 화면에 보일 기록을 만든다. mock 기록은 그 페이지 안에만 남아 테스트마다 새로 만든다. */
async function call<T>(
  page: Page,
  method: 'get' | 'post' | 'put' | 'delete',
  url: string,
  data?: object,
) {
  return page.evaluate(
    async ({ src, ...request }) => {
      const { default: http } = await import(src)
      return (await http.request(request)).data
    },
    { src: await httpUrl(page), method, url, data },
  ) as Promise<T>
}

/** 기본 기간(2주)에는 점수가 날 만큼 기록이 없어 넓은 기간으로 분석을 만든다(role-card.spec.ts 와 같다). */
async function makeAnalysis(page: Page) {
  await call(page, 'post', '/analyses', { periodStart: '2026-01-01', periodEnd: '2027-12-31' })
}

/** 분석 공유 링크를 만들고 그 링크로 여는 화면 주소를 돌려준다. */
async function makeShare(page: Page) {
  await makeAnalysis(page)
  const latest = await call<{ id: number; scores: { jobRoleId: number }[] }>(
    page,
    'get',
    '/analyses/latest',
  )
  const share = await call<{ sharePath: string }>(page, 'post', '/shares', {
    analysisId: latest.id,
    jobRoleId: latest.scores[0]!.jobRoleId,
    includeExperiences: true,
    showNickname: true,
  })
  return share.sharePath
}

/** 실험 제안을 AI 작업으로 만들고, 그 결과를 여는 화면 주소를 돌려준다. */
async function makeProposals(page: Page) {
  const { id } = await call<{ id: number }>(page, 'post', '/ai-jobs', {
    feature: 'EXPERIMENT',
    jobRoleId: 1,
  })
  await expect
    .poll(async () => (await call<{ status: string }>(page, 'get', `/ai-jobs/${id}`)).status, {
      timeout: 30000,
    })
    .toBe('SUCCEEDED')
  return `/experiments/proposals?jobRoleId=1&aiJobId=${id}`
}

/** 내 글을 count 개 쓰고 좋아요를 누른다(인기글과 내 활동에 보인다). */
const makePosts = (count: number) => async (page: Page) => {
  for (let n = 1; n <= count; n += 1) {
    const post = await call<{ id: number }>(page, 'post', '/posts', {
      boardType: 'REVIEW',
      jobRoleId: 1,
      experimentId: null,
      title: `실험 후기 ${n}`,
      body: '직접 해 본 과정을 남겨요.',
      anonymous: false,
    })
    await call(page, 'post', `/posts/${post.id}/like`)
  }
}

/**
 * 챌린지를 등록용 자료(data/seed/demo_challenges)와 같은 10개로 만든다. 쪽 나누기용 마감 챌린지 9개는 휴대폰(360px)에서
 * "삭제"가 1~8px 차이로 접혀, 글자 폭이 조금 다른 컴퓨터마다 줄 수가 달라진다. 접히는지가 분명한 진행 중 챌린지로 바꾼다.
 */
async function makeChallenges(page: Page) {
  for (let id = 5; id <= 13; id += 1) await call(page, 'delete', `/challenges/${id}`)
  await page.evaluate(
    async ({ src }) => {
      const { default: http } = await import(src)
      for (let n = 1; n <= 6; n += 1) {
        const form = new FormData()
        form.set('title', `백엔드 실습 기록 ${n}`)
        form.set('description', '기간 안에 기록해 보세요.')
        form.set('jobRoleId', '1')
        form.set('startDate', '2026-12-15')
        form.set('endDate', '2027-12-31')
        form.set('targetCount', '3')
        await http.post('/challenges', form)
      }
    },
    { src: await httpUrl(page) },
  )
}

/** 운영자 화면은 운영자로, 나머지는 회원으로 로그인한 뒤 다른 화면에서 기다린다(옮겨 갈 때 불러오기가 시작된다). */
async function signIn(page: Page, path: string) {
  if (path.startsWith('/admin')) {
    await login(page)
    await openScreen(page, '/settings')
  } else await loginAs(page, path.startsWith('/settings') ? '/experiences' : '/settings')
  await page.waitForLoadState('networkidle')
}

/** 늦게 채워지는 줄까지 다 들어오고 움직임이 끝나, 잰 값이 더 안 바뀔 때의 값 */
async function settled<T>(read: () => Promise<T>) {
  let last = ''
  let value!: T
  await expect
    .poll(
      async () => {
        value = await read()
        const now = JSON.stringify(value)
        const same = now === last
        last = now
        return same
      },
      { intervals: [500] },
    )
    .toBe(true)
  return value
}

const text = (b: Box) => [b.x, b.y, b.width, b.height].map(Math.round).join(',')

// 폭과 왼쪽 자리는 배치가 같으면 정확히 같다. 위쪽 자리·높이는 글이 몇 줄로 접히느냐에 따라 달라서 여유를 둔다.
// PC 는 거의 접히지 않아 좁게 본다(공고 카드 112 ↔ 144 같은 어긋남을 잡아야 한다). 휴대폰은 한두 줄 차이를 받아 준다.
const SLACK = { desktop: 16, mobile: 48 }

interface Screen {
  name: string
  path: string
  first: number
  slack?: number
  /** 화면에 보일 기록을 먼저 만든다. 문자열을 돌려주면 그 주소를 연다. */
  prepare?: (page: Page) => Promise<string | void>
  /** 이 주소로 시작하는 GET 만 붙잡는다 */
  hold?: string
  /** 카드 틀과 이름은 바로 보이고 안쪽만 점 무늬인 화면 */
  framed?: boolean
}

// first: 맞춰 볼 상자 수. 개수가 데이터마다 다른 목록은 첫 상자만, 홈은 늘 있는 위쪽 상자만 본다.
// 빼 둔 화면
// - 알림(/notifications): 로그인할 때 상단 종이 이미 받아 둬서 옮겨 가면 자리 표시 없이 바로 보인다.
// - 마이페이지의 실험 제약·기록 백업, 설정의 개인정보·계정 관리: 불러오기 전후 모양이 같아 자리 표시가 없다.
// - 마이페이지의 활동 요약·관심 직무, 설정의 비밀번호, 운영 설정: 테두리 있는 스켈레톤 상자가 없어 아래 INNER 에서 높이를 잰다.
const SCREENS: Screen[] = [
  { name: '홈', path: '/', first: 3 },
  { name: '경험 목록', path: '/experiences', first: 1 },
  { name: '경험 상세', path: '/experiences/1', first: 5 },
  { name: '실험 목록', path: '/experiments', first: 1 },
  { name: '실험 상세', path: '/experiments/1', first: 2 },
  { name: '전후 비교', path: '/experiments/3/compare', first: 2 },
  { name: '운영 대시보드', path: '/admin/dashboard', first: 3 },
  { name: '운영 공고', path: '/admin/postings', first: 1 },
  { name: '운영 회원', path: '/admin/users', first: 1 },
  { name: '챌린지 상세', path: '/experiments/challenges/1', first: 3, framed: true },
  // 카드마다 소개 글 줄 수가 달라 PC 에서도 273~328 로 벌어진다
  { name: '챌린지 목록', path: '/experiments/challenges', first: 1, slack: 40 },
  // 휴대폰에서는 역량 칩 줄 수가 폭마다 달라 네 번째 카드까지 차이가 쌓인다: 앞 세 장만 본다
  { name: '직무 비교', path: '/jobs', first: 3 },
  { name: '직무 상세', path: '/jobs/1', first: 4 },
  { name: '경험 공백', path: '/jobs/1/gap', first: 2 },
  { name: '공고 검색', path: '/postings', first: 1 },
  { name: '실시간 공고', path: '/postings?tab=live', first: 1 },
  { name: '자소서 쓰기', path: '/postings/1/cover-letter', first: 3, framed: true },
  { name: '공고 상세', path: '/postings/1', first: 1, framed: true },
  { name: '실시간 공고 상세', path: '/postings/live/900001', first: 1, framed: true },
  { name: '사용자 프로필', path: '/users/3', first: 2 },
  { name: '직무 희망 카드', path: '/cards', first: 2, prepare: makeAnalysis },
  { name: '직무 분석', path: '/analysis', first: 3, prepare: makeAnalysis },
  { name: '진행 기록', path: '/analysis/progress', first: 3 },
  { name: '진행 기록 선호', path: '/analysis/progress?tab=preference', first: 1 },
  {
    name: '실험 제안',
    path: '/experiments/proposals',
    first: 1,
    prepare: makeProposals,
    // 전부 붙잡으면 AI 작업 확인까지 멈춰 제안 목록 자리가 나오지 않는다
    hold: '/experiment-proposals',
  },
  {
    name: '자소서 목록',
    path: '/cover-letters',
    first: 1,
    prepare: async (page) => {
      await call(page, 'put', '/cover-letters/1', {
        questions: [{ question: '지원 동기', limit: 500, text: '기록을 바탕으로 쓴 답이에요.' }],
        excludedExperienceIds: [],
        finished: false,
        baseVersion: 0,
      })
    },
  },
  {
    name: '공유 링크 관리',
    path: '/shares',
    first: 1,
    prepare: async (page) => {
      await makeShare(page)
    },
  },
  // 주소에 토큰이 있어 링크를 만든 뒤 그 주소를 연다
  { name: '공유받은 분석', path: '/shared/:token', first: 3, prepare: makeShare },
  {
    // 팀이 없는 사람에게는 팀 만들기 화면이 나와 모양이 다르다. 여기서는 팀이 있는 경우를 잰다.
    name: '내 팀',
    path: '/team',
    first: 1,
    prepare: async (page) => {
      await call(page, 'post', '/teams', { name: '스켈레톤 팀' })
      await call(page, 'post', '/teams/me/shares', { experienceId: 1 })
    },
  },
  {
    // 링크가 하나도 없으면 안내 한 줄이라 PC 에서 40px 낮다. 링크가 있는 경우를 잰다.
    name: 'GitHub 연결',
    path: '/github',
    first: 1,
    prepare: async (page) => {
      await call(page, 'post', '/experiences/1/github-links', {
        url: 'https://github.com/owner/repo',
      })
    },
  },
  { name: '실험 회고', path: '/experiments/2/retro', first: 3 },
  { name: '경험 수정', path: '/experiences/1/edit', first: 1 },
  { name: '운영 요구 역량', path: '/admin/requirements', first: 2 },
  { name: '운영 챌린지', path: '/admin/challenges', first: 1, prepare: makeChallenges },
  { name: '커뮤니티', path: '/community', first: 1, prepare: makePosts(3) },
  // 글 목록 자리는 다섯 줄 높이다. 내 글이 다섯 개가 되게 만든다(mock 에 1개)
  { name: '커뮤니티 활동', path: '/community/activity', first: 1, prepare: makePosts(4) },
  { name: '글 상세', path: '/community/1', first: 2 },
]

for (const { name, path, first, slack: own, prepare, hold, framed } of SCREENS) {
  test(`${name}: 스켈레톤이 실제 상자와 같은 자리·크기로 보인다`, async ({ page, isMobile }) => {
    const slack = isMobile ? SLACK.mobile : (own ?? SLACK.desktop)
    await signIn(page, path)
    const to = (await prepare?.(page)) ?? path
    await holdResponses(page, hold)
    await moveTo(page, to)
    const dots = page.locator('main .skeleton-dots').filter({ visible: true })
    await expect(dots.first()).toBeVisible()
    await expect
      .poll(async () => (await measure(page, true, framed)).length)
      .toBeGreaterThanOrEqual(first)
    const skeletons = (await measure(page, true, framed)).slice(0, first)

    await release(page)
    await expect(dots).toHaveCount(0)
    const boxes = await settled(() => measure(page, false))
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
  })
}

/** 제목에 해당하는 카드 */
const card = (title: string) => (page: Page) =>
  page
    .locator('main section')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) })
    .filter({ visible: true })
const inMain = (selector: string) => (page: Page) => page.locator(`main ${selector}`)

interface Inner {
  name: string
  path: string
  box: (page: Page) => Locator
  hold?: string
  /** 좁은 화면에는 없는 상자 */
  desktopOnly?: boolean
  /** 좁은 화면에서 먼저 눌러야 하는 탭 */
  mobileTab?: string
  prepare?: (page: Page) => Promise<unknown>
  /** 자리 표시 없이 틀만 먼저 보이는 자리: 불러오기가 끝나면 이 요소가 눌릴 수 있게 된다 */
  ready?: (box: Locator) => Locator
}

// 제목·상자 틀은 이미 보이고 안쪽만 나중에 채워지는 자리. 위의 방식은 스켈레톤 상자만 재서 놓치므로 바깥 상자의 높이를 앞뒤로 잰다.
// 운영 대시보드의 처리할 일은 화면 전체가 스켈레톤이라 위의 '운영 대시보드'가 잰다.
const INNER: Inner[] = [
  {
    name: '공고 상세 내 기록 일치',
    path: '/postings/1',
    box: card('내 기록 일치'),
    hold: '/postings/gap',
    mobileTab: '지원·AI 도우미',
  },
  {
    name: '공고 상세 지원 현황',
    path: '/postings/1',
    box: card('지원 현황'),
    hold: '/postings/1/application',
    mobileTab: '지원·AI 도우미',
  },
  {
    name: '직무 비교 그래프',
    path: '/jobs',
    box: inMain('#compare'),
    hold: '/postings/requirement-stats',
  },
  { name: '홈 내 직무 분석', path: '/', box: card('내 직무 분석'), hold: '/analyses' },
  { name: '마이페이지 기록 잔디', path: '/me', box: inMain('section[aria-labelledby=me-grass]') },
  { name: '마이페이지 최근 경험', path: '/me', box: inMain('section[aria-labelledby=me-recent]') },
  {
    name: '마이페이지 내 정보',
    path: '/me',
    box: (page) => page.locator('aside[aria-label="내 정보"]'),
    desktopOnly: true,
    ready: (box) => box.getByRole('link', { name: '관심 직무 고르기' }),
  },
  {
    name: '마이페이지 관심 직무',
    path: '/me?tab=roles',
    box: inMain('form[aria-label="관심 직무"]'),
  },
  { name: '설정 비밀번호', path: '/settings?tab=password', box: card('비밀번호') },
  {
    name: '운영 설정 AI 챗봇',
    path: '/admin/settings',
    box: inMain('section[aria-label="AI 챗봇"]'),
  },
  {
    name: '커뮤니티 인기글',
    path: '/community',
    box: card('인기글'),
    hold: '/posts/popular',
    prepare: makePosts(3),
  },
  // 경험 상세 오른쪽 칸: 붙인 링크·피드백이 없을 때 틀의 높이가 그대로인지 본다(있으면 그만큼 늘어난다)
  {
    name: '경험 상세 GitHub 링크',
    path: '/experiences/1',
    box: card('GitHub 링크'),
    hold: '/experiences/1/github-links',
    ready: (box) => box.getByRole('button', { name: '링크 추가' }),
  },
  {
    name: '경험 상세 팀 공유',
    path: '/experiences/1',
    box: card('팀 공유'),
    hold: '/experiences/1/feedbacks',
    ready: (box) => box.getByRole('link', { name: /팀에 합류하면/ }),
  },
]

const heightOf = (box: Locator) => box.evaluate((el) => el.getBoundingClientRect().height)

for (const { name, path, box, hold, mobileTab, prepare, ready, desktopOnly } of INNER) {
  test(`${name}: 불러오는 동안에도 상자 높이가 같다`, async ({ page, isMobile }) => {
    test.skip(isMobile && Boolean(desktopOnly), '휴대폰에서는 보이지 않는 상자')
    const slack = isMobile ? SLACK.mobile : SLACK.desktop
    await signIn(page, path)
    await prepare?.(page)
    await holdResponses(page, hold)
    await moveTo(page, path)
    if (mobileTab && isMobile) await page.getByText(mobileTab, { exact: true }).click()
    const target = box(page)
    await expect(target).toBeVisible()
    const dots = target.locator('.skeleton-dots')
    if (ready)
      // 아직 불러오는 중인지 확인한다(다 불러온 뒤의 높이를 두 번 재면 늘 통과한다)
      expect(await ready(target).and(page.locator(':not([disabled])')).count()).toBe(0)
    else await expect(dots.first()).toBeVisible()
    const before = await settled(() => heightOf(target))

    await release(page)
    if (ready) await expect(ready(target)).toBeEnabled()
    await expect(dots).toHaveCount(0)
    const after = await settled(() => heightOf(target))
    expect(
      Math.abs(after - before),
      `불러오는 동안 ${before}, 불러온 뒤 ${after}`,
    ).toBeLessThanOrEqual(slack)
  })
}
