import { expect, test, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'

// 저장·삭제·권한 변경 뒤 목록을 다시 읽는 동안 화면이 위로 튀지 않는지(스크롤 유지)를 본다.
// mock 은 브라우저 안에서 도는 어댑터라, 느린 응답·실패는 axios 어댑터를 감싸서 만든다.

interface Injected {
  /** 요청("get /saved-postings")에 거는 지연(ms)과 실패. match 는 정규식 문자열이다. */
  slow: { match: string; ms: number; once?: boolean }[]
  fail: { match: string; status: number; code: string; message: string }[]
}

async function controlApi(page: Page) {
  await page.evaluate(async () => {
    const path = '/src/api/http.ts'
    const http = (await import(path)).default
    const real = http.defaults.adapter
    const rules = { slow: [], fail: [] } as Injected
    ;(window as unknown as { __api: Injected }).__api = rules
    http.defaults.adapter = async (config: { method: string; url: string }) => {
      const key = `${config.method} ${config.url}`
      const slow = rules.slow.find((r) => new RegExp(r.match).test(key))
      if (slow) {
        if (slow.once) rules.slow.splice(rules.slow.indexOf(slow), 1)
        await new Promise((resolve) => setTimeout(resolve, slow.ms))
      }
      const fail = rules.fail.find((r) => new RegExp(r.match).test(key))
      if (fail) {
        const { status, code, message } = fail
        throw { config, response: { status, data: { code, message } } }
      }
      return real(config)
    }
  })
}
const setRules = (page: Page, rules: Partial<Injected>) =>
  page.evaluate((next) => {
    Object.assign((window as unknown as { __api: Injected }).__api, next)
  }, rules)

const apiPost = (page: Page, url: string, body: unknown) =>
  page.evaluate(
    async ([to, payload]) => {
      const path = '/src/api/http.ts'
      return (await (await import(path)).default.post(to as string, payload)).data
    },
    [url, body] as const,
  )

/** 새로고침하면 mock 데이터가 사라지므로 화면 이동은 라우터로 한다. */
async function push(page: Page, path: string) {
  await page.evaluate((to) => {
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: { config: { globalProperties: { $router: { push: (p: string) => void } } } }
    }
    root.__vue_app__.config.globalProperties.$router.push(to)
  }, path)
  await expect(page).toHaveURL((url) => url.pathname === path)
  await page.waitForLoadState('networkidle')
}

/** 프레임마다 스크롤 위치를 적는다. 돌려주는 함수가 그동안의 가장 위 위치를 알려 준다. */
async function watchScroll(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __minY: number }
    w.__minY = window.scrollY
    const tick = () => {
      w.__minY = Math.min(w.__minY, window.scrollY)
      requestAnimationFrame(tick)
    }
    tick()
  })
  return () => page.evaluate(() => (window as unknown as { __minY: number }).__minY)
}
const scrollY = (page: Page) => page.evaluate(() => window.scrollY)
const toBottom = (page: Page) =>
  page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
const short = (page: Page) =>
  page.setViewportSize({ width: page.viewportSize()?.width ?? 1280, height: 500 })
const dialog = (page: Page) => page.locator('[role=dialog], [role=alertdialog]')
/**
 * 화면 안으로 끌어오지 않고 누른다(Playwright 의 click 은 대상을 스크롤한다).
 * 초점도 옮기지 않아, 누른 버튼이 초점을 받지 않는 경우를 함께 본다.
 */
const press = (page: Page, selector: ReturnType<Page['locator']>) =>
  selector.evaluate((el: HTMLElement) => el.click())

async function openScraps(page: Page, count: number) {
  await login(page)
  await openScreen(page, '/postings')
  await controlApi(page)
  for (let id = 1; id <= count; id += 1) {
    await apiPost(page, '/scraps', { postingId: id })
  }
  await push(page, '/scraps')
  await short(page)
  await expect(page.locator('main li')).toHaveCount(count)
  await toBottom(page)
}

test('관심 공고를 지운 뒤 느리게 다시 읽어도 화면이 위로 튀지 않는다', async ({ page }) => {
  await openScraps(page, 6)
  const rows = page.locator('main li')
  await setRules(page, { slow: [{ match: '^get /saved-postings', ms: 1500 }] })

  const beforeDelete = await scrollY(page)
  expect(beforeDelete).toBeGreaterThan(100)
  const rowHeight = (await rows.last().boundingBox())?.height ?? 0
  const lowest = await watchScroll(page)
  await press(page, rows.last().getByRole('button', { name: '삭제' }))
  await dialog(page).getByRole('button', { name: '삭제', exact: true }).click()
  // 다시 읽기 전에도 지운 줄은 바로 빠진다(한 번 더 지우려다 오류가 나지 않게)
  await expect(rows).toHaveCount(5, { timeout: 1200 })
  await page.waitForTimeout(2000)
  // 지운 한 줄만큼만 올라간다
  expect(await lowest()).toBeGreaterThanOrEqual(beforeDelete - rowHeight - 20)
})

test('다시 읽기가 실패하면 목록을 두고 알리며, 늦게 온 옛 응답이 지운 줄을 되살리지 않는다', async ({
  page,
}) => {
  await openScraps(page, 4)
  const rows = page.locator('main li')
  const removeLast = async () => {
    await press(page, rows.last().getByRole('button', { name: '삭제' }))
    await dialog(page).getByRole('button', { name: '삭제', exact: true }).click()
    await expect(dialog(page)).toHaveCount(0)
  }

  // 첫 새로고침만 느리게: 그 사이에 하나를 더 지운다
  await setRules(page, { slow: [{ match: '^get /saved-postings', ms: 2500, once: true }] })
  await removeLast()
  await expect(rows).toHaveCount(3)
  await removeLast()
  await expect(rows).toHaveCount(2)
  await page.waitForTimeout(3000)
  await expect(rows).toHaveCount(2)

  await setRules(page, {
    fail: [{ match: '^get /saved-postings', status: 500, code: 'INTERNAL', message: '서버 오류' }],
  })
  await removeLast()
  await expect(rows).toHaveCount(1)
  await expect(
    page.getByRole('status').filter({ hasText: '목록을 새로 받지 못했어요' }),
  ).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: '서버 오류' })).toBeVisible()
  await setRules(page, { fail: [] })
  await page.getByRole('alert').getByRole('button', { name: '다시 시도' }).click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(rows).toHaveCount(1)
})

test('저장 번호가 같은 등록 공고와 실시간 공고를 섞지 않고 누른 줄만 지운다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  await controlApi(page)
  const live = await page.evaluate(async () => {
    const path = '/src/api/http.ts'
    const http = (await import(path)).default
    return (await http.get('/postings/live')).data.content[0].id as number
  })
  const saved = await apiPost(page, '/live-scraps', { livePostingId: live })
  const registered = await apiPost(page, '/scraps', { postingId: 1 })
  expect(registered.id).toBe(saved.id)
  await push(page, '/scraps')
  const rows = page.locator('main li')
  await expect(rows).toHaveCount(2)
  const liveRow = rows.filter({ has: page.getByText('공공기관', { exact: true }) })
  await setRules(page, { slow: [{ match: '^get /saved-postings', ms: 2000 }] })

  // 다시 읽기 전에 먼저 빼는 줄이 다른 종류의 줄이 아니다
  await expect(liveRow).toHaveCount(1)
  await press(page, liveRow.getByRole('button', { name: '삭제' }))
  await dialog(page).getByRole('button', { name: '삭제', exact: true }).click()
  await expect(rows).toHaveCount(1, { timeout: 1200 })
  await expect(liveRow).toHaveCount(0)
})

test('공유 링크를 연장·회수한 뒤 느리게 다시 읽어도 화면이 위로 튀지 않는다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/analysis')
  await controlApi(page)
  const analysis = await page.evaluate(async () => {
    const path = '/src/api/http.ts'
    const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toLocaleDateString('sv-SE')
    const body = { periodStart: day(13), periodEnd: day(0) }
    return (await (await import(path)).default.post('/analyses', body)).data
  })
  for (let i = 0; i < 4; i += 1) {
    await apiPost(page, '/shares', {
      analysisId: analysis.id,
      jobRoleId: analysis.scores[0].jobRoleId,
      includeExperiences: false,
      showNickname: false,
      expiresInDays: 7,
    })
  }
  await push(page, '/shares')
  await short(page)
  const rows = page.locator('main li')
  await expect(rows).toHaveCount(4)
  await setRules(page, { slow: [{ match: '^get /shares$', ms: 1500 }] })

  const last = rows.last()
  await press(page, last.getByRole('button', { name: '연장', exact: true }))
  await last.getByRole('button', { name: '7일' }).scrollIntoViewIfNeeded()
  let before = await scrollY(page)
  expect(before).toBeGreaterThan(100)
  let lowest = await watchScroll(page)
  await press(page, last.getByRole('button', { name: '7일' }))
  await page.waitForTimeout(2500)
  // 연장 기간 줄이 접힌 만큼만 올라간다
  expect(await lowest()).toBeGreaterThanOrEqual(before - 120)
  await expect(rows).toHaveCount(4)

  await toBottom(page)
  before = await scrollY(page)
  lowest = await watchScroll(page)
  await press(page, last.getByRole('button', { name: '회수', exact: true }))
  await dialog(page).getByRole('button', { name: '회수', exact: true }).click()
  // 다시 읽기 전에도 회수한 카드에는 회수 버튼이 없다
  await expect(last.getByRole('button', { name: '회수', exact: true })).toHaveCount(0, {
    timeout: 1200,
  })
  await page.waitForTimeout(2500)
  // 회수한 카드가 짧아진 만큼만 올라간다
  expect(await lowest()).toBeGreaterThanOrEqual(before - 120)
})

test('회원 권한 변경이 거절돼도 표를 두고 다시 읽고, 거절 이유를 알린다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/users')
  await controlApi(page)
  await short(page)
  const table = page.getByRole('link', { name: '민지' })
  await expect(table).toBeVisible()
  await setRules(page, {
    slow: [{ match: '^get /admin/users', ms: 1500 }],
    fail: [
      {
        match: '^patch /admin/users/\\d+/role',
        status: 409,
        code: 'ADMIN_ROLE_LOCKED',
        message: '운영자 권한은 바꿀 수 없어요.',
      },
    ],
  })
  await toBottom(page)
  const before = await scrollY(page)
  expect(before).toBeGreaterThan(100)
  const lowest = await watchScroll(page)
  const grant = page.getByRole('button', { name: 'MENTOR 부여' })
  const count = await grant.count()
  await press(page, grant.last())
  await dialog(page).getByRole('button', { name: '부여하기' }).click()
  await expect(dialog(page)).toHaveCount(0)
  // 다시 읽기 전에도 거절된 회원의 버튼은 사라진다
  await expect(grant).toHaveCount(count - 1, { timeout: 1200 })
  await expect(page.getByRole('status').filter({ hasText: '역할을 바꾸지 못했어요' })).toBeVisible()
  await page.waitForTimeout(2000)
  expect(await lowest()).toBeGreaterThanOrEqual(before - 2)
  await expect(table).toBeVisible()
})

test('실험 전후 비교를 다시 만드는 동안 보던 비교를 두어 화면이 위로 튀지 않는다', async ({
  page,
}) => {
  await login(page)
  await openScreen(page, '/analysis')
  await controlApi(page)
  // 후 분석이 오래된 상태(STALE)로 보이게 비교 응답만 바꾼다
  await page.evaluate(async () => {
    const path = '/src/api/http.ts'
    const http = (await import(path)).default
    const next = http.defaults.adapter
    http.defaults.adapter = async (config: { url: string }) => {
      const response = await next(config)
      if (config.url === '/analyses/compare') response.data.after.status = 'STALE'
      return response
    }
  })
  await push(page, '/experiments/3/compare')
  await short(page)
  const button = page.getByRole('button', { name: '새 기록 반영해 다시 비교' })
  await expect(button).toBeVisible()
  await setRules(page, { slow: [{ match: '^get /(analyses/compare|experiments/3$)', ms: 1500 }] })

  await toBottom(page)
  const before = await scrollY(page)
  expect(before).toBeGreaterThan(100)
  const lowest = await watchScroll(page)
  await press(page, button)
  // 다시 읽는 동안에는 버튼을 또 누를 수 없다
  await expect(page.locator('main button', { hasText: '새 기록 반영해 다시 비교' })).toBeDisabled()
  // 실험 응답(약 2초)과 비교 응답(약 4초) 사이를 본다. 읽는 동안에는 자리가 그대로여야 한다
  // (끝난 뒤에는 새 비교의 내용만큼 높이가 달라질 수 있다).
  await page.waitForTimeout(2800)
  expect(await lowest()).toBeGreaterThanOrEqual(before - 2)
  await expect(page.locator('main button', { hasText: '새 기록 반영해 다시 비교' })).toBeDisabled()
})

// 아래는 탭·검색·새로고침으로 목록이 뼈대로 바뀌어 화면이 튀던 곳이다.

/** 맨 아래에서 action 을 하고, 다시 읽기가 끝날 때까지 스크롤이 그 자리에 있는지 본다. */
async function expectHeld(page: Page, action: () => Promise<unknown>) {
  await short(page)
  await page.waitForLoadState('networkidle')
  await toBottom(page)
  const before = await scrollY(page)
  expect(before).toBeGreaterThan(20)
  const lowest = await watchScroll(page)
  await action()
  await page.waitForTimeout(2000)
  expect(await lowest()).toBeGreaterThanOrEqual(before - 2)
}
const slowly = async (page: Page, match: string) => {
  await controlApi(page)
  await setRules(page, { slow: [{ match, ms: 1200 }] })
}

test('운영자 목록은 다시 읽는 동안 위로 튀지 않는다: 추출 검수 상태 탭', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/requirements')
  await slowly(page, '^get /admin/requirements')
  await expectHeld(page, () => press(page, page.getByRole('button', { name: /^승인/ }).first()))
})

test('운영자 목록은 다시 읽는 동안 위로 튀지 않는다: 공고 관리 새로고침', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/postings')
  await slowly(page, '^get /(admin/)?postings')
  await expectHeld(page, () =>
    press(page, page.getByRole('button', { name: '새로고침', exact: true })),
  )
})

test('운영자 목록은 다시 읽는 동안 위로 튀지 않는다: 회원 검색', async ({ page }) => {
  await login(page)
  await openScreen(page, '/admin/users')
  await slowly(page, '^get /admin/users')
  const search = page.locator('main form').filter({ has: page.getByRole('searchbox') })
  await page.getByRole('searchbox').fill('없는 회원')
  await expectHeld(page, () => search.evaluate((form: HTMLFormElement) => form.requestSubmit()))
})

test('공개 프로필의 팔로워·팔로잉 탭을 바꿔도 위로 튀지 않는다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/users/1')
  await slowly(page, 'follow')
  await expectHeld(page, () => press(page, page.getByRole('button', { name: /^팔로잉 \d/ })))
})

test('관심 공고에서 지원 현황 탭으로 바꿔도 위로 튀지 않는다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  await controlApi(page)
  for (let id = 1; id <= 8; id += 1) await apiPost(page, '/scraps', { postingId: id })
  await push(page, '/scraps')
  await setRules(page, { slow: [{ match: 'applications', ms: 1200 }] })
  await expectHeld(page, () =>
    page.evaluate(() => {
      const root = document.querySelector('#app') as unknown as {
        __vue_app__: { config: { globalProperties: { $router: { replace: (p: string) => void } } } }
      }
      root.__vue_app__.config.globalProperties.$router.replace('/scraps?tab=applications')
    }),
  )
})
