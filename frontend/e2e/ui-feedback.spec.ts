import { expect, test, type Page } from '@playwright/test'
import { login, loginAs } from './helpers'
import { fillAccountStep, verifySignupEmail } from './signup-helpers'

// 12/21 화면 개선 피드백(docs/ares-0410/changes/2026-12-21-WT-07-화면-개선-피드백-반영.md)의 화면 동작.

/** 팝업 바깥(왼쪽 위 구석)을 누른다. 좁은 화면에서도 팝업 여백 16px 밖이다. */
const clickOutside = (page: Page) => page.mouse.click(4, 4)

test.describe('회원가입', () => {
  test('비밀번호 확인이 다르면 알리고, 약관 없이 가입하면 항목마다 오류, 전체 동의는 둘 다 체크한다', async ({
    page,
  }) => {
    await page.goto('/signup')
    await verifySignupEmail(page, 'e2e-signup@example.com')
    await page.locator('input[autocomplete="new-password"]').first().fill('Password123!')
    const confirm = page.getByLabel('비밀번호 확인')
    await confirm.fill('Password124!')
    await page.getByLabel('닉네임').fill('화면점검')
    await page.getByRole('button', { name: '다음', exact: true }).click()

    await expect(page.getByText('비밀번호가 서로 달라요.')).toBeVisible()
    await confirm.fill('Password123!')
    await page.getByRole('button', { name: '다음', exact: true }).click()
    await page.getByRole('button', { name: '가입하기' }).click()
    await expect(page.getByText('이용약관에 동의해 주세요.')).toBeVisible()
    await expect(page.getByText('개인정보 수집·이용에 동의해 주세요.')).toBeVisible()

    await page.getByText('전체 동의').click()
    await expect(page.getByRole('checkbox', { name: /이용약관에 동의해요/ })).toBeChecked()
    await expect(
      page.getByRole('checkbox', { name: /개인정보 수집·이용에 동의해요/ }),
    ).toBeChecked()
    await expect(page.getByText('이용약관에 동의해 주세요.')).toHaveCount(0)
  })

  test('확인 칸에 오류가 보일 때 비밀번호 쪽을 고쳐 같아지면 오류가 바로 사라진다', async ({
    page,
  }) => {
    await page.goto('/signup')
    await verifySignupEmail(page, 'e2e-signup@example.com')
    const password = page.locator('input[autocomplete="new-password"]').first()
    await password.fill('Password123!')
    const confirm = page.getByLabel('비밀번호 확인')
    await confirm.fill('Password124!')
    await confirm.blur()
    await expect(page.getByText('비밀번호가 서로 달라요.')).toBeVisible()
    await password.fill('Password124!')
    await expect(page.getByText('비밀번호가 서로 달라요.')).toHaveCount(0)
  })

  test('비밀번호 보기는 눈 아이콘 버튼이고 누르면 글자가 보인다', async ({ page }) => {
    await page.goto('/signup')
    await verifySignupEmail(page, 'e2e-signup@example.com')
    const password = page.locator('input[autocomplete="new-password"]').first()
    await password.fill('secret-123')
    const toggle = page.getByRole('button', { name: '비밀번호 보기' }).first()
    await expect(toggle).toHaveText('')
    // 아이콘은 지금 상태를 그린다: 숨김은 슬래시 있는 가는 눈, 보임은 슬래시 없는 굵은 눈
    const slash = page.locator('path[d="M2.5 2.5L17.5 17.5"]')
    await expect(toggle.locator(slash)).toHaveCount(1)
    await expect(toggle.locator('svg')).toHaveAttribute('stroke-width', '1.25')
    await toggle.click()
    await expect(password).toHaveAttribute('type', 'text')
    const shown = page.getByRole('button', { name: '비밀번호 숨기기' }).first()
    await expect(shown.locator(slash)).toHaveCount(0)
    await expect(shown.locator('svg')).toHaveAttribute('stroke-width', '2.25')
  })

  test('약관 "보기"는 본문 팝업을 열고 바깥을 누르면 닫힌다', async ({ page }) => {
    await page.goto('/signup')
    await verifySignupEmail(page, 'e2e-signup@example.com')
    await fillAccountStep(page, '약관보기')
    await page.getByRole('button', { name: '보기', exact: true }).first().click()
    const dialog = page.getByRole('dialog', { name: '이용약관' })
    await expect(dialog).toBeVisible()
    await clickOutside(page)
    await expect(dialog).toBeHidden()
  })
})

test.describe('상단바', () => {
  test.beforeEach(({ page }) => {
    test.skip(
      (page.viewportSize()?.width ?? 0) < 1100,
      '마우스로 펼치는 상단 메뉴는 1100px 이상에만 있다',
    )
  })

  test('메뉴에 올리면 모든 세부 메뉴가 겹치지 않게 펼쳐지고, 세부 메뉴를 누르면 이동하며 접힌다', async ({
    page,
  }) => {
    await loginAs(page, '/me') // 로그인 전용이라 상단바 메뉴는 로그인 뒤에 쓴다
    const nav = page.getByRole('navigation', { name: '주 메뉴' })
    await expect(nav.getByRole('link', { name: '홈', exact: true })).toHaveCount(0)
    await nav.getByRole('link', { name: '실험실', exact: true }).hover()

    const proposal = nav.getByRole('link', { name: '실험 제안' })
    const scraps = nav.getByRole('link', { name: '관심 공고' })
    await expect(proposal).toBeVisible()
    await expect(scraps).toBeVisible()
    // 옆 열끼리 겹치지 않는다(12/21 확인에서 찾은 버그)
    const a = (await proposal.boundingBox())!
    const b = (await scraps.boundingBox())!
    expect(a.x + a.width).toBeLessThanOrEqual(b.x)

    // 상단 칸과 세부 항목은 모두 같은 크기이고, 세부 항목은 자기 칸과 가운데가 맞는다
    const boxes = await nav.evaluate((el) =>
      [...el.querySelectorAll(':scope > ul > li')].map((li) =>
        [...li.querySelectorAll(':scope > a, :scope > ul a')].map((a) => {
          const { x, width, height } = a.getBoundingClientRect()
          return { center: Math.round(x + width / 2), width: Math.round(width), height }
        }),
      ),
    )
    expect(new Set(boxes.flat().map((box) => box.width)).size).toBe(1)
    expect(new Set(boxes.map(([top]) => top.height)).size).toBe(1)
    expect(new Set(boxes.flatMap((column) => column.slice(1)).map((box) => box.height)).size).toBe(
      1,
    )
    for (const column of boxes) expect(new Set(column.map((box) => box.center)).size).toBe(1)

    await nav.getByRole('link', { name: '등록 공고' }).click()
    await expect(page).toHaveURL(/\/postings$/)
    await expect(proposal).toBeHidden()
  })

  test('직무 목록·비교 메뉴는 검색하거나 예전 주소로 들어와도 선택된 것으로 보인다', async ({
    page,
  }) => {
    await loginAs(page, '/analysis')
    const nav = page.getByRole('navigation', { name: '주 메뉴' })
    const compare = nav.getByRole('link', { name: '직무 목록·비교' })
    const expand = () => nav.getByRole('link', { name: '직무 분석', exact: true }).hover()

    await expand()
    await expect(compare).toBeVisible()

    await compare.click()
    await expect(page).toHaveURL(/\/jobs$/)
    await page.getByRole('combobox', { name: '직무 검색' }).fill('API')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/keyword=API/)
    await expand()
    await expect(compare).toHaveAttribute('aria-current', 'page')

    // 예전 메뉴 주소(?mode=compare)로 들어와도 같은 화면이 열리고 그 메뉴가 강조된다
    await page.goto('/jobs?mode=compare')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('직무 목록·비교')
    await expand()
    await expect(compare).toHaveAttribute('aria-current', 'page')
  })
})

test('상단 메뉴가 보이는 가장 좁은 폭에서 운영자 여섯 칸이 로고·계정과 겹치지 않는다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 800 })
  await login(page) // mock 운영자
  const nav = page.getByRole('navigation', { name: '주 메뉴' })
  const logo = (await page.getByRole('link', { name: 'Fitroute 홈' }).boundingBox())!
  const first = (await nav.getByRole('link', { name: '경험 기록', exact: true }).boundingBox())!
  const last = (await nav.getByRole('link', { name: '운영', exact: true }).boundingBox())!
  const accountButton = page.getByRole('button', { name: '내 계정 메뉴' })
  await expect(accountButton).toHaveText(/^\S$/) // 검정 원 안에 이름 첫 글자만
  const account = (await accountButton.boundingBox())!
  expect(logo.x + logo.width).toBeLessThanOrEqual(first.x)
  expect(last.x + last.width).toBeLessThanOrEqual(account.x)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true)
})

test('하단 이용약관 링크: 맨 위로 올라가는 순간 이미 새 화면이다(이전 화면이 먼저 올라가지 않는다)', async ({
  page,
}) => {
  await loginAs(page, '/postings')
  await expect(page.getByRole('heading', { name: '등록 공고' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '페이지 이동' })).toBeVisible() // 목록까지 다 그려진 뒤
  // 목록이 늦게 그려지면 페이지가 아직 짧으므로, 기다리는 동안 계속 맨 아래로 내린다
  await page.waitForFunction(() => {
    window.scrollTo(0, document.documentElement.scrollHeight)
    return window.scrollY > 200
  })
  // 클릭 뒤 처음 맨 위(0)가 된 순간의 화면 제목을 남긴다. 클릭 직전에 켜서 그 전 스크롤은 섞이지 않는다.
  await page.evaluate(() => {
    const w = window as unknown as { __topHeading?: string }
    window.addEventListener('scroll', () => {
      if (window.scrollY === 0 && w.__topHeading === undefined)
        w.__topHeading = document.querySelector('main h1')?.textContent?.trim() ?? ''
    })
  })
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
  await page.getByRole('contentinfo').getByRole('link', { name: '이용약관' }).click()
  await expect(page).toHaveURL(/\/terms$/)
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __topHeading?: string }).__topHeading))
    .toBe('이용약관')
})

test('처음 연 화면에서 바로 내린 스크롤이 잠시 뒤 맨 위로 끌려 올라가지 않는다', async ({
  page,
}) => {
  // 바로 그려지는 정적 화면(이용약관)을 낮은 창으로 열어, 열자마자 내린다
  await page.setViewportSize({ width: 1440, height: 400 })
  await page.goto('/terms')
  await page.waitForFunction(() => {
    window.scrollTo(0, document.documentElement.scrollHeight)
    return window.scrollY > 200
  })
  await page.waitForTimeout(900) // 전환 신호 시간 제한(600ms)보다 길게 기다린다
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
})

test.describe('모달', () => {
  test('입력 팝업: 첫 초점은 입력칸, 쓰고 바깥을 누르면 묻고, 계속 작성하면 내용이 남고, Esc 뒤 Enter 로 닫힌다', async ({
    page,
  }) => {
    await loginAs(page, '/schedules')
    await page.getByRole('button', { name: '일정 추가' }).first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(page.getByRole('button', { name: '닫기' })).not.toBeFocused()

    const title = dialog.getByLabel('제목')
    await title.fill('e2e 일정')
    await clickOutside(page)
    await expect(dialog.getByText('작성 중인 내용이 있어요')).toBeVisible()

    await dialog.getByRole('button', { name: '계속 작성' }).click()
    await expect(title).toHaveValue('e2e 일정')

    await page.keyboard.press('Escape')
    await expect(dialog.getByRole('button', { name: '닫기' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialog).toBeHidden()
  })

  test('닫을지 묻는 동안 Tab·Shift+Tab 은 "계속 작성"·"닫기" 사이에서만 돈다(숨은 입력 칸으로 가지 않는다)', async ({
    page,
  }) => {
    await loginAs(page, '/schedules')
    await page.getByRole('button', { name: '일정 추가' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('제목').fill('e2e 일정')
    // 바깥을 눌러 물어도 초점은 "닫기"에 남는다(배경 mousedown 이 초점을 body 로 빼지 않는다)
    await clickOutside(page)
    await expect(dialog.getByText('작성 중인 내용이 있어요')).toBeVisible()

    const keep = dialog.getByRole('button', { name: '계속 작성' })
    const discard = dialog.getByRole('button', { name: '닫기' })
    await expect(discard).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(keep).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(discard).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(keep).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(discard).toBeFocused()
    await expect(dialog).toBeVisible()

    // "계속 작성"으로 돌아가면 묻기 전에 쓰던 칸으로 초점이 돌아오고, 바로 Shift+Tab 해도 모달 밖으로 나가지 않는다
    const title = dialog.getByLabel('제목')
    await keep.click()
    await expect(title).toHaveValue('e2e 일정')
    await expect(title).toBeFocused()
    const focusInModal = () =>
      page.evaluate(() => {
        const el = document.activeElement
        return Boolean(el?.closest('[role="dialog"]')) && !el?.closest('[inert]')
      })
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Shift+Tab')
      expect(await focusInModal()).toBe(true)
    }
    // 초점이 모달 틀 자체에 있어도 Shift+Tab·Tab 은 안쪽 끝·처음으로 간다
    for (const key of ['Shift+Tab', 'Tab']) {
      await dialog.evaluate((el) => (el as HTMLElement).focus())
      await page.keyboard.press(key)
      expect(await focusInModal()).toBe(true)
      expect(await dialog.evaluate((el) => document.activeElement !== el)).toBe(true)
    }

    // Esc 로 다시 묻고 Esc 로 돌아가도 같은 칸으로 돌아온다
    await title.focus()
    await page.keyboard.press('Escape')
    await expect(discard).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(title).toBeFocused()
  })

  test('저장하는 동안에는 Esc·×·바깥 클릭이 닫지도 묻지도 않는다', async ({ page }) => {
    await page.clock.install()
    await loginAs(page, '/schedules')
    await page.getByRole('button', { name: '일정 추가' }).first().click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('select').first().selectOption({ index: 1 })
    await dialog.getByLabel('제목').fill('e2e 저장 중')
    await dialog.getByLabel('날짜', { exact: false }).first().fill('2026-12-30')
    // mock 응답은 타이머로 온다. 시계를 멈춰 "저장 중"을 붙잡아 둔다
    await page.clock.pauseAt(new Date(Date.now() + 60_000))
    const submit = dialog.locator('button[type=submit]')
    await submit.click()
    await expect(submit).toBeDisabled()
    // 진행 문구에는 줄임표를 붙이지 않는다(12/23)
    await expect(submit.getByText('저장 중', { exact: true })).toHaveCount(1)
    // 하나씩 본다. 묻는 칸이 떠도 다음 동작이 다시 닫아 버리면 놓친다
    const closers = {
      Esc: () => dialog.press('Escape'),
      '×': () => dialog.getByRole('button', { name: '닫기' }).click(),
      '바깥 클릭': () => clickOutside(page),
    }
    for (const [name, tryClose] of Object.entries(closers)) {
      await tryClose()
      await expect(dialog.getByText('작성 중인 내용이 있어요'), name).toBeHidden()
      await expect(dialog.getByLabel('제목'), name).toBeVisible()
    }
    await expect(submit).toBeDisabled()
    await page.clock.resume()
    await expect(dialog).toBeHidden()
  })

  test('입력하지 않은 팝업은 바깥을 누르면 바로 닫힌다', async ({ page }) => {
    await loginAs(page, '/schedules')
    await page.getByRole('button', { name: '일정 추가' }).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await clickOutside(page)
    await expect(page.getByRole('dialog')).toBeHidden()
  })

  test('삭제 확인창은 "삭제"에 초점이 있어 Enter 로 확인된다', async ({ page }) => {
    await loginAs(page, '/experiences/5')
    const checkin = page.getByRole('listitem').filter({ hasText: '12/10' })
    await expect(checkin).toBeVisible()
    await checkin.getByRole('button', { name: '삭제' }).click()
    const confirm = page.getByRole('dialog', { name: '체크아웃을 삭제할까요?' })
    await expect(confirm.getByRole('button', { name: '삭제' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(confirm).toBeHidden()
    await expect(page.getByRole('listitem').filter({ hasText: '12/10' })).toHaveCount(0)
  })
})

test('설정 "온보딩 다시 보기"는 이미 본 홈 안내도 처음부터 다시 연다', async ({ page }) => {
  await loginAs(page, '/settings?tab=account')
  // 본 여부는 계정 기준이고 캐시 키는 계정마다 따로다(Home:u<id>). 다시 보기는 본 여부와 상관없이 연다.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage))
      if (key.includes('tour')) localStorage.setItem(key, '1')
    localStorage.setItem('fitroute:tour:v1:Home', '1')
  })
  await page.getByRole('link', { name: '온보딩 다시 보기' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText(/둘러보기 1 \/ \d+/)).toBeVisible()
  await expect(page.getByRole('dialog', { name: '경험 기록' })).toBeVisible()
})

test('로고는 첫 화면·가입·로그인·로그인한 화면에서 같은 자리, 같은 크기다', async ({ page }) => {
  const logoBox = async () => {
    const logo = page.getByRole('img', { name: 'Fitroute', exact: true }).first()
    await expect(logo).toBeVisible()
    const box = (await logo.boundingBox())!
    // 상단바의 아래 테두리 1px 때문에 생기는 0.5px 차이는 버린다
    return { ...box, y: Math.ceil(box.y) }
  }
  if ((page.viewportSize()?.width ?? 0) >= 1100) {
    await page.setViewportSize({ width: 1600, height: 900 })
  }
  await page.goto('/welcome')
  const first = await logoBox()
  for (const path of ['/signup', '/login', '/terms']) {
    await page.goto(path)
    expect(await logoBox(), path).toEqual(first)
  }
  await loginAs(page, '/me')
  expect(await logoBox()).toEqual(first)
})
