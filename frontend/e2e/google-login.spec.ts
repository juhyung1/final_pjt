import { expect, test } from '@playwright/test'
import { expectNoHorizontalOverflow } from './helpers'

// 구글 로그인 화면(12/21). 실제 구글 승인 화면은 거치지 않는다(mock 모드). 서버 콜백이 돌려주는 결과 쿼리와
// mock 의 가입 대기(/auth/google/pending)로 화면 동작을 본다. 서버 흐름은 백엔드 GoogleLoginApiTest 가 본다.

test('로그인 화면의 "Google로 계속하기"는 같은 창에서 서버 시작 주소로 가고, 돌아갈 화면을 넘긴다', async ({
  page,
}) => {
  await page.goto('/login?redirect=%2Fcommunity')
  const google = page.getByRole('link', { name: 'Google로 계속하기' })
  await expect(google).toHaveAttribute(
    'href',
    '/api/auth/google/start?mode=login&redirect=%2Fcommunity',
  )
  await expect(google).not.toHaveAttribute('target', '_blank')
  await expect(google).toHaveText('Google로 계속하기')
  await expect(google).toHaveCSS('color', 'rgb(255, 255, 255)')
  // 구글 버튼이 이메일·비밀번호 폼보다 위에 있다
  const buttonBox = await google.boundingBox()
  const inputBox = await page.getByLabel('이메일 또는 아이디').boundingBox()
  expect(buttonBox!.y).toBeLessThan(inputBox!.y)
  await expectNoHorizontalOverflow(page)
  await page.goto('/signup')
  await expect(google).toBeVisible()
  await expect(google).toHaveCSS('color', 'rgb(255, 255, 255)')
})

test('구글에서 돌아온 오류는 로그인 화면에 안내하고 주소에서 지운다', async ({ page }) => {
  await page.goto('/login?oauth=error&reason=NOT_CONFIGURED')
  await expect(page.getByRole('alert')).toHaveText(/구글 로그인은 아직 준비 중이에요/)
  await expect(page).toHaveURL(/\/login$/)
})

test('구글 가입: 이름은 묻지 않고, 약관 없이 가입하면 막고, 동의하면 가입해 바로 로그인된다', async ({
  page,
}) => {
  await page.goto('/signup/google')
  await expect(page.getByText('mock-google@example.com')).toBeVisible()
  await expect(page.getByLabel('이름')).toHaveCount(0)
  await page.getByLabel('닉네임').fill('구글닉')
  await page.getByRole('button', { name: '가입하고 시작하기' }).click()
  await expect(page.getByText('이용약관에 동의해 주세요.')).toBeVisible()

  await page.getByText('전체 동의').click()
  await page.getByRole('button', { name: '가입하고 시작하기' }).click()
  await expect(page).toHaveURL(/\/$/)
  // 로그인 표시: 알림 벨은 모바일·데스크톱 모두에 보인다(내 계정 메뉴는 모바일에서 숨는다)
  await expect(page.getByRole('button', { name: /^알림/ })).toBeVisible()
})

test('구글 가입: 닉네임 칸을 벗어나면 겹치는지 알린다', async ({ page }) => {
  await page.goto('/signup/google')
  const nickname = page.getByLabel('닉네임')
  await nickname.fill('테스트운영자')
  await nickname.blur()
  await expect(page.getByText('이미 사용 중이에요', { exact: true })).toBeVisible()

  await nickname.fill('구글닉')
  await expect(page.getByText('이미 사용 중이에요', { exact: true })).toHaveCount(0)
  await nickname.blur()
  await expect(page.getByText('사용할 수 있어요', { exact: true })).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('구글 가입 회원의 탈퇴는 구글로 다시 확인해야 켜진다', async ({ page }) => {
  // mock: 아이디가 google_ 로 시작하면 구글 가입 회원(비밀번호 없음)
  await page.goto('/login?redirect=%2Fsettings%3Ftab%3Dwithdraw')
  await page.getByLabel('아이디').fill('google_e2e')
  await page.locator('input[autocomplete="current-password"]').fill('mock-only')
  await page.locator('input[autocomplete="current-password"]').press('Enter')
  // 예전 주소(?tab=withdraw)는 계정 관리에서 탈퇴 창을 연 모습으로 보인다
  await expect(page).toHaveURL(/\/settings\?tab=account$/)

  await expect(page.getByText('구글로 가입한 계정이라')).toBeVisible()
  await expect(page.getByRole('button', { name: '구글로 다시 확인' })).toBeVisible()
  await expect(page.getByRole('button', { name: '탈퇴하기' })).toBeDisabled()
  await expect(page.getByLabel('비밀번호 확인')).toHaveCount(0)

  // 서버 콜백이 재인증 성공으로 돌려보낸 상태: 탈퇴 창이 바로 열리고 탈퇴하기가 켜진다
  await page.goto('/settings?reauth=google')
  await expect(page.getByText('구글 계정을 확인했어요')).toBeVisible()
  await expect(page.getByRole('button', { name: '탈퇴하기' })).toBeEnabled()
  await expect(page).toHaveURL(/\/settings\?tab=account$/)

  // 취소하면 창이 닫히고, 개인정보에는 내부 아이디 대신 구글 이메일이 보인다
  await page.getByRole('dialog').getByRole('button', { name: '취소' }).click()
  await expect(page.getByRole('button', { name: '탈퇴하기' })).toHaveCount(0)
  await page
    .getByRole('navigation', { name: '설정 메뉴' })
    .getByRole('link', { name: '개인정보' })
    .click()
  await expect(page.locator('main').getByText('google-user@example.com')).toBeVisible()
  await expect(page.locator('main').getByText('google_e2e')).toHaveCount(0)
})

test('이메일이 없는 구글 회원은 내부 아이디 대신 "구글 계정"으로 보인다', async ({ page }) => {
  // mock 의 구글 회원은 이메일이 있다. 개발 서버가 주는 mock 모듈에서 그 값만 비운다.
  const email = "'google-user@example.com'"
  await page.route('**/src/api/mock/adapter.js*', async (route) => {
    const response = await route.fetch()
    const source = await response.text()
    expect(source).toContain(email)
    await route.fulfill({ response, body: source.replace(email, 'null') })
  })
  await page.goto('/login?redirect=%2Fsettings')
  await page.getByLabel('아이디').fill('google_e2e')
  await page.locator('input[autocomplete="current-password"]').fill('mock-only')
  await page.locator('input[autocomplete="current-password"]').press('Enter')
  await expect(page.locator('main').getByText('구글 계정', { exact: true })).toBeVisible()

  if ((page.viewportSize()?.width ?? 0) >= 768) {
    await page.getByRole('button', { name: /^내 계정 메뉴/ }).click()
    await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible()
  }
  await expect(page.getByText('google_e2e')).toHaveCount(0)

  await page.goto('/me')
  // 휴대폰에는 내 정보 상자가 없다
  await expect(page.getByRole('heading', { level: 1, name: '활동 요약' })).toBeVisible()
  if ((page.viewportSize()?.width ?? 0) >= 768) {
    await expect(
      page.getByRole('complementary', { name: '내 정보' }).getByText('구글 계정', { exact: true }),
    ).toBeVisible()
  }
  await expect(page.getByText('google_e2e')).toHaveCount(0)
})
