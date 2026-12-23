import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { expectNoHorizontalOverflow, loginAs } from './helpers'

// 직무 희망 카드(12/23 디자인 v2): 고르기 칸·한 줄 소개가 카드에 바로 보이고, 카드만 PNG 로 저장하고, A4 한 쪽에 인쇄된다. mock 서버만 쓴다.
const card = (page: Page) => page.getByRole('article', { name: /직무 희망/ })
const INTRO = '안정적인 결제 시스템을 만드는 사람'

/** mock 에 분석을 만들고 카드 화면을 연다. 기본 기간(2주)에는 점수가 날 만큼 기록이 없어 넓은 기간으로 직접 요청한다. */
async function openCard(page: Page) {
  await loginAs(page, '/jobs')
  await page.waitForLoadState('networkidle')
  await page.evaluate(async () => {
    // 화면이 실제로 쓰는 http 를 찾는다(주소에 ?t= 가 붙을 수 있다)
    const url = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => name.includes('/src/api/http.ts'))
      .pop()
    if (!url) throw new Error('http.ts 를 찾지 못했어요')
    const { default: http } = await import(url)
    await http.post('/analyses', { periodStart: '2026-01-01', periodEnd: '2027-12-31' })
  })
  await moveTo(page, '/cards')
  await expect(card(page)).toBeVisible()
}
const moveTo = (page: Page, path: string) =>
  page.evaluate((to) => {
    const root = document.querySelector('#app') as unknown as {
      __vue_app__: {
        config: { globalProperties: { $router: { push: (path: string) => Promise<unknown> } } }
      }
    }
    // 확인창이 이동을 붙들 수 있어 끝나기를 기다리지 않는다
    void root.__vue_app__.config.globalProperties.$router.push(to)
  }, path)

test('카드: 유형 이름·막대·역량이 보이고, 직무 두 개와 한 줄 소개가 바로 반영된다', async ({
  page,
}) => {
  await openCard(page)
  await expect(card(page).getByRole('heading', { name: '백엔드 개발자' })).toBeVisible()
  await expect(card(page).getByText('잘하고 좋아함')).toBeVisible()
  await expect(card(page).getByText(/^경험 기록 \d+건에서 확인했어요$/)).toBeVisible()
  await expect(card(page).getByRole('list', { name: '기록에서 확인한 역량' })).toBeVisible()

  const second = page.getByLabel('함께 넣을 직무 (선택)')
  await second.selectOption({ label: '프론트엔드 개발자' })
  await expect(card(page).getByRole('heading', { name: '프론트엔드 개발자' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await second.selectOption({ label: '넣지 않음' })
  await expect(card(page).getByRole('heading', { name: '프론트엔드 개발자' })).toHaveCount(0)

  const intro = page.getByLabel('한 줄 소개 (선택)')
  await intro.fill(INTRO)
  await expect(card(page).getByText(INTRO)).toBeVisible()
  await intro.fill('  ')
  await expect(card(page).getByText(INTRO)).toHaveCount(0)
})

test('카드: 소개를 쓰고 저장 없이 나가면 묻고, 이미지로 저장하면 묻지 않는다', async ({ page }) => {
  await openCard(page)
  await page.getByLabel('한 줄 소개 (선택)').fill(INTRO)
  const canUnload = () =>
    page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
  expect(await canUnload()).toBe(false)

  await moveTo(page, '/jobs')
  const dialog = page.getByRole('dialog', { name: '이 화면을 나갈까요?' })
  await dialog.getByRole('button', { name: '취소' }).click()
  await expect(page).toHaveURL(/\/cards$/)

  const box = (await card(page).boundingBox())!
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: '이미지 저장' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^직무희망카드_\d{4}-\d{2}-\d{2}\.png$/)
  const path = test.info().outputPath('card.png')
  await download.saveAs(path)
  // PNG 머리말의 너비·높이(16~23번째 바이트)는 화면 카드의 두 배다: 카드만 담겼다는 뜻
  const png = await readFile(path)
  expect(Math.abs(png.readUInt32BE(16) - box.width * 2)).toBeLessThanOrEqual(2)
  expect(Math.abs(png.readUInt32BE(20) - box.height * 2)).toBeLessThanOrEqual(2)

  expect(await canUnload()).toBe(true)
  await moveTo(page, '/jobs')
  await expect(page).toHaveURL(/\/jobs$/)
})

test('카드: 직무 두 개와 소개를 넣어도 A4 한 쪽에 인쇄된다', async ({ page }) => {
  await openCard(page)
  await page.getByLabel('함께 넣을 직무 (선택)').selectOption({ label: '프론트엔드 개발자' })
  await page.getByLabel('한 줄 소개 (선택)').fill(INTRO)
  await expect(card(page).getByRole('list', { name: '기록에서 확인한 역량' })).toHaveCount(2)
  const path = test.info().outputPath('card.pdf')
  const pdf = await page.pdf({ path, preferCSSPageSize: true, printBackground: false })
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
})
