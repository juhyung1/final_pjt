import { expect, test, type Page } from '@playwright/test'
import { tourDialog } from './helpers'

// A-03 챌린지 등록의 '파일 고르기'와 'AI로 만들기'. mock 만 쓴다(AI 를 부르지 않는다).
// 1×1 PNG. 직접 올리는 파일 대신 쓴다.
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

type Recorder = Window & { sentImages: string[] }

const form = (page: Page) => page.getByRole('dialog', { name: '챌린지 등록' })
const list = (page: Page) => page.getByRole('region', { name: '챌린지 목록' })
const button = (page: Page, name: string) => form(page).getByRole('button', { name, exact: true })
const preview = (page: Page) => form(page).getByRole('img', { name: '이미지 미리보기' })
const titleBox = (page: Page) => form(page).getByRole('textbox', { name: /^제목/ })
const sentImages = (page: Page) => page.evaluate(() => (window as unknown as Recorder).sentImages)

async function openAdminForm(page: Page) {
  // mock 은 요청이 네트워크로 나가지 않아, 등록 요청에 실은 파일 이름을 FormData 에서 적어 둔다.
  await page.addInitScript(() => {
    const sent: string[] = []
    ;(window as unknown as Recorder).sentImages = sent
    const append = FormData.prototype.append
    FormData.prototype.append = function (name: string, value: string | Blob, fileName?: string) {
      if (name === 'image' && value instanceof File) sent.push(value.name)
      // 파일 이름이 없을 때는 세 번째 인자를 아예 넘기지 않는다
      Reflect.apply(append, this, fileName ? [name, value, fileName] : [name, value])
    }
  })
  await page.goto('/login?redirect=%2Fadmin%2Fchallenges')
  await page.getByLabel('아이디').fill('admin')
  const password = page.locator('input[autocomplete="current-password"]')
  await password.fill('e2e-mock-pass')
  await password.press('Enter')
  await expect(list(page)).toBeVisible()
  await tourDialog(page)
    .getByRole('button', { name: '건너뛰기' })
    .click({ timeout: 1500 })
    .catch(() => {})
  await page.getByRole('button', { name: '챌린지 등록', exact: true }).click()
  await expect(form(page)).toBeVisible()
}

async function fillSubject(page: Page, title: string) {
  await titleBox(page).fill(title)
  await form(page).getByRole('combobox', { name: /^직무/ }).selectOption({ label: '백엔드 개발자' })
}

async function fillRest(page: Page) {
  await form(page)
    .getByRole('textbox', { name: /^시작일/ })
    .fill('2027-01-05')
  await form(page)
    .getByRole('textbox', { name: /^종료일/ })
    .fill('2027-01-20')
  await form(page)
    .getByRole('spinbutton', { name: /^목표 횟수/ })
    .fill('3')
}

const uploadPng = (page: Page) =>
  form(page)
    .getByLabel('챌린지 이미지 파일')
    .setInputFiles({ name: 'mine.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') })

const expectNoSidewaysScroll = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0)

test('AI로 만들기: 빈 제목 안내 → 만들기 → 미리보기 → 등록하면 창이 닫힌다', async ({
  page,
}, testInfo) => {
  await openAdminForm(page)
  await expect(button(page, '파일 고르기')).toBeVisible()
  await expect(form(page).getByText('15초쯤 걸려요')).toBeVisible()
  await expect(form(page).getByText('운영자는 AI 횟수 제한이 없어요.')).toBeVisible()
  await button(page, 'AI로 만들기').click()
  await expect(form(page).getByText('제목을 입력해 주세요.')).toBeVisible()
  await expect(form(page).getByText('직무를 골라 주세요.')).toBeVisible()
  await expect(preview(page)).toHaveCount(0)

  await fillSubject(page, 'AI 그림 챌린지')
  await button(page, 'AI로 만들기').click()
  // 버튼 이름은 그대로 두고 처리 중을 aria-busy 로 알린다(BaseButton)
  await expect(button(page, 'AI로 만들기')).toHaveAttribute('aria-busy', 'true')
  await expect(button(page, '등록')).toBeDisabled()
  await expect(preview(page)).toBeVisible()
  await expect(button(page, '다시 만들기')).toBeEnabled()
  const isDrawn = await preview(page).evaluate(
    (image) => (image as HTMLImageElement).naturalWidth > 0,
  )
  expect(isDrawn).toBe(true)
  await expectNoSidewaysScroll(page)
  await form(page).screenshot({ path: testInfo.outputPath('ai-preview.png') })

  await fillRest(page)
  await button(page, '등록').click()
  await expect(form(page)).toHaveCount(0)
  await expect(list(page).getByText('AI 그림 챌린지')).toBeVisible()
  expect(await sentImages(page)).toEqual(['challenge-ai.jpg'])
})

test('이미지 없이도 등록한다', async ({ page }) => {
  await openAdminForm(page)
  await fillSubject(page, '그림 없는 챌린지')
  await fillRest(page)
  await button(page, '등록').click()
  await expect(list(page).getByText('그림 없는 챌린지')).toBeVisible()

  // 등록한 뒤 다시 연 창도 × 와 Esc 로 닫힌다('저장 중' 표시가 남으면 닫히지 않는다).
  await page.getByRole('button', { name: '챌린지 등록', exact: true }).click()
  await expect(form(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(form(page)).toBeHidden()
  expect(await sentImages(page)).toEqual([])
})

test('나중에 고른 파일이 만든 그림을 대신하고, 빼면 비워진다', async ({ page }) => {
  await openAdminForm(page)
  await fillSubject(page, '두 이미지 챌린지')
  await button(page, 'AI로 만들기').click()
  await expect(preview(page)).toBeVisible()
  await uploadPng(page)
  await expect(button(page, 'AI로 만들기')).toBeVisible()
  // 좁은 화면에서도 '이미지 빼기' 가 창 밖으로 밀려나지 않는다
  const card = await form(page).boundingBox()
  const remove = await button(page, '이미지 빼기').boundingBox()
  if (!card || !remove) throw new Error('이미지 빼기 버튼을 찾지 못했다')
  expect(remove.x + remove.width).toBeLessThanOrEqual(card.x + card.width)
  await button(page, '이미지 빼기').click()
  await expect(preview(page)).toHaveCount(0)
  await uploadPng(page)
  await fillRest(page)
  await button(page, '등록').click()
  await expect(list(page).getByText('두 이미지 챌린지')).toBeVisible()
  expect(await sentImages(page)).toEqual(['mine.png'])
})

test('만드는 중에 파일을 고르면 늦게 온 그림을 버린다', async ({ page }) => {
  await openAdminForm(page)
  await fillSubject(page, '늦은 그림')
  await button(page, 'AI로 만들기').click()
  await expect(button(page, 'AI로 만들기')).toHaveAttribute('aria-busy', 'true')
  await uploadPng(page)
  const uploaded = await preview(page).getAttribute('src')
  await expect(button(page, '등록')).toBeEnabled()
  // mock 은 약 1초 뒤에 답한다. 답이 온 뒤에도 고른 파일이 남아 있어야 한다.
  await page.waitForTimeout(2000)
  await expect(preview(page)).toHaveAttribute('src', uploaded ?? '')
})

test('입력하던 등록 창을 닫으려 하면 먼저 묻는다', async ({ page }) => {
  await openAdminForm(page)
  await titleBox(page).fill('쓰던 챌린지')
  await page.keyboard.press('Escape')
  await expect(page.getByText('작성 중인 내용이 있어요')).toBeVisible()
  await page.getByRole('button', { name: '계속 작성' }).click()
  await expect(titleBox(page)).toHaveValue('쓰던 챌린지')
})
