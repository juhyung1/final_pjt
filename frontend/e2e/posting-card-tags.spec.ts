import { expect, test, type Locator, type Page } from '@playwright/test'
import { login, openScreen } from './helpers'

// 공고 카드 태그(12/23): 종류별로 둘부터 "첫 번째 외 n개"로 줄이고, 마감 표시와 책갈피는 늘 첫 줄 오른쪽에 있다.
const cards = (page: Page) => page.locator('main').getByRole('article')

/** 책갈피가 카드의 첫 줄(회사 이름과 같은 높이)에 있고 카드 밖으로 나가지 않는다 */
async function expectScrapOnFirstLine(card: Locator, company: string) {
  const name = (await card.getByText(company, { exact: true }).boundingBox())!
  const scrap = (await card.getByRole('button', { name: '관심 공고 저장' }).boundingBox())!
  const box = (await card.boundingBox())!
  expect(Math.abs(scrap.y + scrap.height / 2 - (name.y + name.height / 2))).toBeLessThan(8)
  expect(scrap.x + scrap.width).toBeLessThanOrEqual(box.x + box.width)
}

test('실시간 카드는 고용 형태를 "외 n개"로 줄이고 지역을 보이지 않는다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings?tab=live')
  const card = cards(page).filter({ hasText: '클라우드 운영 담당 (예시)' })
  await expect(card.getByText('신입+경력', { exact: true })).toBeVisible()
  await expect(card.getByText('정규직 외 1개', { exact: true })).toBeVisible()
  await expect(card.getByText(/무기계약직|세종|서울/)).toHaveCount(0)
  await expectScrapOnFirstLine(card, '예시공공기관 C')
  // 하나뿐이면 그대로 보인다
  const single = cards(page).filter({ hasText: '정보보안 전문 인력 (예시)' })
  await expect(single.getByText('정규직', { exact: true })).toBeVisible()

  // 기관 이름이 길어 줄이 바뀌어도 마감 표시와 책갈피는 첫 줄에 남는다
  const name = card.getByText('예시공공기관 C', { exact: true })
  await name.evaluate((el) => (el.textContent = '아주 긴 이름의 예시 공공기관 '.repeat(6).trim()))
  const box = (await card.boundingBox())!
  const scrap = (await card.getByRole('button', { name: '관심 공고 저장' }).boundingBox())!
  expect(scrap.y - box.y).toBeLessThan(24)
})

test('등록 공고 카드는 필수·우대마다 칩 하나로 줄인다', async ({ page }) => {
  await login(page)
  await openScreen(page, '/postings')
  await expect(cards(page).first()).toBeVisible()
  await expect(
    cards(page)
      .getByText(/ 외 \d+개$/)
      .first(),
  ).toBeVisible()
  await expect(cards(page).getByText(/^\+\d+$/)).toHaveCount(0)
  for (const card of await cards(page).all()) {
    for (const label of ['필수', '우대']) {
      const name = card.getByText(label, { exact: true })
      if ((await name.count()) === 0) continue
      // 묶음마다 이름표 하나이고, 칩은 이름표와 같은 줄에 있다
      const a = (await name.boundingBox())!
      const b = (await name.locator('xpath=following-sibling::*[1]').boundingBox())!
      expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2))).toBeLessThan(4)
    }
  }
})
