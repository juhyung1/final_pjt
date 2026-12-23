import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'
import { fillAccountStep, verifySignupEmail } from './signup-helpers'

// 이메일 가입·비밀번호 찾기·재설정·변경 화면(12/22). mock 모드: 메일은 보내지 않고 인증 번호는 123456,
// 토큰이 'expired' 면 만료된 링크다(src/api/mock/adapter.js). 서버 규칙은 백엔드 EmailSignupApiTest·PasswordApiTest 가 본다.

const newPassword = (page: Page) => page.locator('input[autocomplete="new-password"]')
const currentPassword = (page: Page) => page.locator('input[autocomplete="current-password"]')

async function fillRestOfSignup(page: Page) {
  await fillAccountStep(page, '메일가입')
  await page.getByText('전체 동의').click()
}

const stepHeading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name })
// 단계 표시줄에서 지금 단계
const currentStep = (page: Page) =>
  page.getByRole('list', { name: '가입 단계' }).locator('[aria-current="step"]')
const emailBox = (page: Page) => page.getByRole('textbox', { name: '이메일', exact: true })

test('가입: 1단계는 이메일만 묻고, 인증하면 계정, 약관, 가입하면 내 상황으로 넘어간다', async ({
  page,
}) => {
  await page.goto('/signup?redirect=%2Fcommunity')
  await expect(currentStep(page)).toContainText('이메일')
  await expect(page.getByRole('link', { name: 'Google로 계속하기' })).toBeVisible()
  await expect(newPassword(page)).toHaveCount(0)
  await expect(page.getByLabel('닉네임')).toHaveCount(0)
  // 번호 칸과 스팸함 안내는 처음부터 보이고, 번호를 보내기 전에는 칸이 잠겨 있다
  const code = page.getByLabel('인증 번호')
  const confirm = page.getByRole('button', { name: '확인', exact: true })
  await expect(page.getByText('메일이 오지 않았을 경우 스팸함도 확인해 주세요.')).toBeVisible()
  await expect(code).toBeDisabled()
  await expect(confirm).toBeDisabled()
  await expectNoHorizontalOverflow(page)

  await emailBox(page).fill('e2e-mail@example.com')
  await page.getByRole('button', { name: '인증 번호 받기' }).click()
  await expect(page.getByRole('button', { name: /^\d+초 후 다시 받기$/ })).toBeDisabled()
  await expect(page.getByText('10분 안에 6자리 번호를 입력해 주세요.')).toBeVisible()
  await expect(page.getByText(/스팸함/)).toHaveCount(1)
  await expectNoHorizontalOverflow(page)
  await code.fill('000000')
  await confirm.click()
  await expect(page.getByText('인증 번호가 맞지 않아요.')).toBeVisible()
  await code.fill('123456')
  await code.press('Enter')

  await expect(stepHeading(page, '2단계 · 계정 정보')).toBeFocused()
  await expect(currentStep(page)).toContainText('계정')
  await expect(page.getByText('e2e-mail@example.com')).toBeVisible()
  // 지나간 단계는 화면에서 사라져 눌리거나 읽히지 않는다
  await expect(emailBox(page)).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Google로 계속하기' })).toHaveCount(0)
  await expect(page.getByLabel('이름')).toHaveCount(0)
  await expectNoHorizontalOverflow(page)

  await fillRestOfSignup(page)
  await page.getByRole('button', { name: '가입하기' }).click()

  await expect(stepHeading(page, /4단계 · 내 상황/)).toBeFocused()
  await expect(currentStep(page)).toContainText('내 상황(선택)')
  await expectNoHorizontalOverflow(page)
  await page.getByRole('button', { name: '건너뛰기' }).click()
  await expect(page).toHaveURL(/\/community$/)
})

test('가입: 2단계에서 이메일을 바꾸러 돌아가면 다른 입력은 남고, 주소를 고치면 다시 인증한다', async ({
  page,
}) => {
  await page.goto('/signup')
  await verifySignupEmail(page, 'first@example.com')
  await fillRestOfSignup(page)

  // 약관에서 계정으로 돌아가도 쓴 값과 동의가 남는다
  await page.getByRole('button', { name: '이전', exact: true }).click()
  await expect(stepHeading(page, '2단계 · 계정 정보')).toBeFocused()
  await expect(newPassword(page).nth(1)).toHaveValue('Password123!')
  await page.getByRole('button', { name: '다음', exact: true }).click()
  await expect(page.getByRole('checkbox', { name: '전체 동의' })).toBeChecked()
  await page.getByRole('button', { name: '이전', exact: true }).click()

  await page.getByRole('button', { name: '이메일 바꾸기' }).click()
  await expect(emailBox(page)).toBeFocused()
  await expect(emailBox(page)).toHaveValue('first@example.com')
  await expect(newPassword(page)).toHaveCount(0)
  // 주소를 안 바꾸면 인증을 다시 하지 않고 돌아간다
  await page.getByRole('button', { name: '다음', exact: true }).click()
  await expect(stepHeading(page, '2단계 · 계정 정보')).toBeFocused()
  await expect(newPassword(page).first()).toHaveValue('Password123!')

  // 이메일 칸에서 Enter 를 눌러도 번호를 다시 보내지 않고 "다음"과 같이 넘어간다
  await page.getByRole('button', { name: '이메일 바꾸기' }).click()
  await emailBox(page).press('Enter')
  await expect(stepHeading(page, '2단계 · 계정 정보')).toBeFocused()

  await page.getByRole('button', { name: '이메일 바꾸기' }).click()
  await emailBox(page).fill('second@example.com')
  await expect(page.getByText('이메일이 인증됐어요.')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '다음', exact: true })).toHaveCount(0)
  await verifySignupEmail(page, 'second@example.com')
  await expect(page.getByLabel('닉네임')).toHaveValue('메일가입')
})

test('가입: 다시 받기를 기다리는 동안 이메일 칸의 Enter 는 번호를 다시 보내지 않는다', async ({
  page,
}) => {
  await page.goto('/signup')
  await emailBox(page).fill('wait@example.com')
  await emailBox(page).press('Enter')
  await page.getByLabel('인증 번호').fill('12')
  await expect(page.getByRole('button', { name: /^\d+초 후 다시 받기$/ })).toBeDisabled()
  await emailBox(page).press('Enter')
  // 다시 보냈다면 응답이 온 뒤 쓰던 번호가 지워진다
  await page.waitForTimeout(1000)
  await expect(page.getByLabel('인증 번호')).toHaveValue('12')
})

test('가입: 제출할 때 이메일 인증이 만료됐으면 1단계로 돌아가 알린다', async ({ page }) => {
  await page.goto('/signup')
  // mock: expired@example.com 은 가입할 때 인증 만료(EMAIL_NOT_VERIFIED)로 답한다
  await verifySignupEmail(page, 'expired@example.com')
  await fillRestOfSignup(page)
  await page.getByRole('button', { name: '가입하기' }).click()

  await expect(currentStep(page)).toContainText('이메일')
  await expect(page.getByText('이메일 인증을 먼저 해 주세요.')).toHaveCount(1)
  await expect(emailBox(page)).toBeFocused()
  await expect(page.getByRole('button', { name: '인증 번호 받기' })).toBeEnabled()
})

test('가입: 이미 쓰는 이메일은 번호를 받을 때 바로 알리고, 주소를 고치면 안내가 사라진다', async ({
  page,
}) => {
  await page.goto('/signup')
  const email = page.getByRole('textbox', { name: '이메일', exact: true })
  await email.fill('taken@example.com')
  const send = page.getByRole('button', { name: '인증 번호 받기' })
  await send.click()

  const notice = page.getByText('이미 사용된 이메일이에요', { exact: true })
  await expect(notice).toBeVisible()
  await expect(email).toHaveAttribute('aria-invalid', 'true')
  const block = notice.locator('..')
  await expect(block.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login')
  await expect(block.getByRole('link', { name: '비밀번호 찾기' })).toHaveAttribute(
    'href',
    '/find-password',
  )
  // 메일을 보내지 않았으니 번호 칸은 잠긴 채이고 재요청 대기도 없다
  await expect(page.getByLabel('인증 번호')).toBeDisabled()
  await expect(send).toBeEnabled()
  await expectNoHorizontalOverflow(page)

  await email.fill('taken2@example.com')
  await expect(notice).toHaveCount(0)
  await expect(email).not.toHaveAttribute('aria-invalid', 'true')
  await send.click()
  await expect(page.getByLabel('인증 번호')).toBeEnabled()
})

test('가입: 닉네임 칸을 벗어나면 겹치는지 알리고, 값을 고치면 이전 결과를 지운다', async ({
  page,
}) => {
  await page.goto('/signup')
  await verifySignupEmail(page, 'nickname@example.com')
  const nickname = page.getByLabel('닉네임')
  const taken = page.getByText('이미 사용 중이에요', { exact: true })
  const free = page.getByText('사용할 수 있어요', { exact: true })

  await nickname.fill('테스트운영자')
  await nickname.blur()
  await expect(taken).toBeVisible()
  await expect(free).toHaveCount(0)

  await nickname.fill('새닉네임')
  await expect(taken).toHaveCount(0)
  await expect(free).toHaveCount(0)
  await nickname.blur()
  await expect(free).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('가입: 서버가 닉네임이 겹친다고 답하면 계정 단계로 돌아가 그 칸에 알린다', async ({
  page,
}) => {
  await page.goto('/signup')
  await verifySignupEmail(page, 'dup-nick@example.com')
  await fillAccountStep(page, '테스트운영자')
  await page.getByText('전체 동의').click()
  await page.getByRole('button', { name: '가입하기' }).click()
  await expect(currentStep(page)).toContainText('계정')
  await expect(page.getByLabel('닉네임')).toBeFocused()
  await expect(page.getByLabel('닉네임')).toHaveAttribute('aria-invalid', 'true')
})

test('로그인 안내는 회원 전용 화면에서 넘어왔을 때만 보인다', async ({ page }) => {
  const notice = page.getByText('로그인하면 볼 수 있어요')
  await page.goto('/login?redirect=%2Fme')
  await expect(notice).toBeVisible()
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: '다시 오신 걸 환영해요' })).toBeVisible()
  await expect(notice).toHaveCount(0)
})

test('소개·약관·개인정보 화면은 밑줄 탭으로 오가고, 없는 주소는 홈으로 갈 수 있다', async ({
  page,
}) => {
  await page.goto('/terms')
  const tabs = page.getByRole('navigation', { name: '서비스 안내' })
  await expect(tabs.getByRole('link', { name: '이용약관' })).toHaveAttribute('aria-current', 'page')
  await tabs.getByRole('link', { name: '개인정보처리방침' }).click()
  await expect(page).toHaveURL(/\/privacy$/)
  await expect(page.getByRole('heading', { level: 1, name: '개인정보처리방침' })).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await page.goto('/no-such-page')
  await expect(page.getByRole('heading', { name: '페이지를 찾을 수 없어요' })).toBeVisible()
  await expect(page.getByRole('button', { name: '이전 화면' })).toBeVisible()
  await expect(page.getByRole('link', { name: '홈으로' })).toBeVisible()
})

test('로그인의 "비밀번호 찾기"에서 링크를 요청하면 가입 여부를 말하지 않고 안내한다', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('link', { name: '비밀번호 찾기' }).click()
  await expect(page).toHaveURL(/\/find-password$/)
  // 화면 전환 중에는 로그인 칸이 잠깐 남아 있어 제목이 뜬 뒤에 입력한다
  await expect(page.getByRole('heading', { name: '비밀번호 찾기' })).toBeVisible()
  await expect(page.getByText('가입한 이메일로 비밀번호 재설정 링크를 보내 드려요.')).toBeVisible()

  await page.getByRole('textbox', { name: '이메일', exact: true }).fill('not-an-email')
  await page.getByRole('button', { name: '링크 받기' }).click()
  await expect(page.getByText('이메일 주소 형식으로 입력해 주세요.')).toBeVisible()

  await page.getByRole('textbox', { name: '이메일', exact: true }).fill('anyone@example.com')
  await page.getByRole('button', { name: '링크 받기' }).click()
  await expect(
    page.getByText('가입한 이메일이라면 링크가 도착하고, 링크는 10분 동안 한 번만 쓸 수 있어요.'),
  ).toBeVisible()
  await expect(
    page.getByText('구글 계정과 이메일 인증 없이 만든 아이디는 쓸 수 없어요.'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: /^\d+초 후 다시 받기$/ })).toBeDisabled()
  await expectNoHorizontalOverflow(page)
})

test('재설정 링크: 토큰은 주소 창에서 지우고, 새 비밀번호를 정하면 로그인으로 안내한다', async ({
  page,
}) => {
  await page.goto('/reset-password#token=e2e-token')
  await expect(page).toHaveURL(/\/reset-password$/)
  await newPassword(page).first().fill('Changed456!')
  await newPassword(page).nth(1).fill('Changed457!')
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click()
  await expect(page.getByText('비밀번호가 서로 달라요.')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await newPassword(page).nth(1).fill('Changed456!')
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click()
  await expect(page.getByText('비밀번호를 바꿨어요.')).toBeVisible()
  await page.getByRole('link', { name: '로그인하기' }).click()
  await expect(page).toHaveURL(/\/login$/)
})

test('만료됐거나 링크 없이 들어오면 다시 받게 안내한다', async ({ page }) => {
  await page.goto('/reset-password#token=expired')
  await expect(page.getByText('링크가 만료됐거나 이미 사용됐어요.')).toBeVisible()
  await expect(newPassword(page)).toHaveCount(0)
  await page.getByRole('link', { name: '링크 다시 받기' }).click()
  await expect(page).toHaveURL(/\/find-password$/)

  await page.goto('/reset-password')
  await expect(page.getByText('메일로 받은 링크를 눌러 들어와 주세요.')).toBeVisible()
})

test('설정: 현재 비밀번호가 맞아야 바뀐다', async ({ page }) => {
  await loginAs(page, '/settings?tab=password')
  await expect(currentPassword(page)).toHaveCount(0)
  await page.getByRole('button', { name: '비밀번호 변경' }).click()
  await currentPassword(page).fill('wrong')
  await newPassword(page).first().fill('Changed456!')
  await newPassword(page).nth(1).fill('Changed456!')
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click()
  await expect(page.getByText('현재 비밀번호가 맞지 않아요.')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await currentPassword(page).fill('e2e-mock-pass')
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click()
  await expect(page.getByText('비밀번호를 바꿨어요.')).toBeVisible()
  await expect(currentPassword(page)).toHaveCount(0)
})

test('설정: 구글 가입 회원에게는 비밀번호 변경이 없다', async ({ page }) => {
  await page.goto('/login?redirect=%2Fsettings%3Ftab%3Dpassword')
  await page.getByLabel('이메일 또는 아이디').fill('google_e2e')
  await currentPassword(page).fill('mock-only')
  await currentPassword(page).press('Enter')
  await expect(page).toHaveURL(/\/settings\?tab=password$/)
  await expect(page.getByText('따로 바꿀 비밀번호가 없어요')).toBeVisible()
  await expect(page.getByRole('button', { name: '비밀번호 변경' })).toHaveCount(0)
})
