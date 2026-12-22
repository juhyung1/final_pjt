import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 이메일 가입·비밀번호 찾기·재설정·변경 화면(12/22). mock 모드: 메일은 보내지 않고 인증 번호는 123456,
// 토큰이 'expired' 면 만료된 링크다(src/api/mock/adapter.js). 서버 규칙은 백엔드 EmailSignupApiTest·PasswordApiTest 가 본다.

const newPassword = (page: Page) => page.locator('input[autocomplete="new-password"]')
const currentPassword = (page: Page) => page.locator('input[autocomplete="current-password"]')

async function fillRestOfSignup(page: Page) {
  await newPassword(page).first().fill('Password123!')
  await newPassword(page).nth(1).fill('Password123!')
  await page.getByLabel('이름').fill('테스트')
  await page.getByLabel('닉네임').fill('메일가입')
  await page.getByText('전체 동의').click()
}

test('가입: 번호를 받아 확인해야 가입되고, 다시 받기는 잠시 막힌다', async ({ page }) => {
  await page.goto('/signup')
  await page.getByRole('textbox', { name: '이메일', exact: true }).fill('e2e-mail@example.com')
  await fillRestOfSignup(page)
  await page.getByRole('button', { name: '가입하기' }).click()
  await expect(page.getByText('이메일 인증을 먼저 해 주세요.')).toBeVisible()

  await page.getByRole('button', { name: '인증 번호 받기' }).click()
  await expect(page.getByRole('button', { name: /다시 받기 \d+초/ })).toBeDisabled()
  await expectNoHorizontalOverflow(page)
  const code = page.getByLabel('인증 번호')
  await code.fill('000000')
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await expect(page.getByText('인증 번호가 맞지 않아요.')).toBeVisible()
  await code.fill('123456')
  await code.press('Enter')
  await expect(page.getByText('이메일이 인증됐어요.')).toBeVisible()

  await page.getByRole('button', { name: '가입하기' }).click()
  await expect(page.getByText('회원 · 2/2 단계')).toBeVisible()
})

test('가입: 인증한 뒤 주소를 고치면 다시 인증해야 한다', async ({ page }) => {
  await page.goto('/signup')
  const email = page.getByRole('textbox', { name: '이메일', exact: true })
  await email.fill('first@example.com')
  await page.getByRole('button', { name: '인증 번호 받기' }).click()
  await page.getByLabel('인증 번호').fill('123456')
  await page.getByRole('button', { name: '확인', exact: true }).click()
  await expect(page.getByText('이메일이 인증됐어요.')).toBeVisible()

  await email.fill('second@example.com')
  await expect(page.getByText('이메일이 인증됐어요.')).toHaveCount(0)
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
  // 메일을 보내지 않았으니 번호 칸도 재요청 대기도 없다
  await expect(page.getByLabel('인증 번호')).toHaveCount(0)
  await expect(send).toBeEnabled()
  await expectNoHorizontalOverflow(page)

  await email.fill('taken2@example.com')
  await expect(notice).toHaveCount(0)
  await expect(email).not.toHaveAttribute('aria-invalid', 'true')
  await send.click()
  await expect(page.getByLabel('인증 번호')).toBeVisible()
})

test('가입: 닉네임 칸을 벗어나면 겹치는지 알리고, 값을 고치면 이전 결과를 지운다', async ({
  page,
}) => {
  await page.goto('/signup')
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

test('로그인의 "비밀번호 찾기"에서 링크를 요청하면 가입 여부를 말하지 않고 안내한다', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('link', { name: '비밀번호 찾기' }).click()
  await expect(page).toHaveURL(/\/find-password$/)
  // 화면 전환 중에는 로그인 칸이 잠깐 남아 있어 제목이 뜬 뒤에 입력한다
  await expect(page.getByRole('heading', { name: '비밀번호 찾기' })).toBeVisible()

  await page.getByRole('textbox', { name: '이메일', exact: true }).fill('not-an-email')
  await page.getByRole('button', { name: '링크 받기' }).click()
  await expect(page.getByText('이메일 주소 형식으로 입력해 주세요.')).toBeVisible()

  await page.getByRole('textbox', { name: '이메일', exact: true }).fill('anyone@example.com')
  await page.getByRole('button', { name: '링크 받기' }).click()
  await expect(page.getByText(/가입한 이메일이라면 메일을 보냈어요/)).toBeVisible()
  await expect(page.getByRole('button', { name: /다시 받기 \d+초/ })).toBeDisabled()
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
  await currentPassword(page).fill('wrong')
  await newPassword(page).first().fill('Changed456!')
  await newPassword(page).nth(1).fill('Changed456!')
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click()
  await expect(page.getByText('현재 비밀번호가 맞지 않아요.')).toBeVisible()
  await expectNoHorizontalOverflow(page)

  await currentPassword(page).fill('e2e-mock-pass')
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click()
  await expect(page.getByText('비밀번호를 바꿨어요.')).toBeVisible()
  await expect(currentPassword(page)).toHaveValue('')
})

test('설정: 구글 가입 회원에게는 비밀번호 변경이 없다', async ({ page }) => {
  await page.goto('/login?redirect=%2Fsettings%3Ftab%3Dpassword')
  await page.getByLabel('이메일 또는 아이디').fill('google_e2e')
  await currentPassword(page).fill('mock-only')
  await currentPassword(page).press('Enter')
  await expect(page).toHaveURL(/\/settings\?tab=password$/)
  await expect(page.getByText('따로 바꿀 비밀번호가 없어요')).toBeVisible()
  await expect(page.getByRole('button', { name: '비밀번호 바꾸기' })).toHaveCount(0)
})
