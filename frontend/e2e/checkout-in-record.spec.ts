import { expect, test, type Page } from '@playwright/test'
import { loginAs, openScreen } from './helpers'
import { nextRecordStep } from './recordSteps'

// 새 경험을 저장하면 1분 체크아웃이 팝업으로 뜬다(WT-07). mock 데이터는 메모리에만 있어서 저장 뒤에는 새로고침 없이 확인한다.
const TITLE = 'e2e 새 기록 제목'
const TASK = 'e2e 체크아웃 함께 남기기'

const saveButton = (page: Page) => page.getByRole('button', { name: '저장하기' })
const titleInput = (page: Page) => page.getByRole('textbox', { name: /^제목/ })
const path = (pathname: string) => (url: URL) => url.pathname === pathname && url.search === ''

async function fillExperience(page: Page) {
  await page.getByRole('combobox', { name: /^종류/ }).selectOption({ index: 1 })
  await titleInput(page).fill(TITLE)
  await page.getByLabel('한 일').fill(TASK)
}

const popup = (page: Page) => page.getByRole('dialog', { name: '1분 체크아웃' })
const popupSave = (page: Page) =>
  popup(page).getByRole('button', { name: '저장', exact: true }).click()
const later = (page: Page) => popup(page).getByRole('button', { name: '나중에 하기' }).click()

/** 역량 단계에서 경험을 저장해 체크아웃 팝업을 연다 */
async function saveExperience(page: Page) {
  await nextRecordStep(page, '역량')
  await saveButton(page).click()
  await expect(popup(page)).toBeVisible()
}

/** mock 데이터를 지키려고 새로고침 없이 목록으로 가서 새 기록이 하나인지 본다 */
async function expectSavedOnce(page: Page) {
  await page.evaluate(() => {
    history.pushState({}, '', '/experiences')
    dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(page.getByRole('listitem').filter({ hasText: TITLE })).toHaveCount(1)
}

const goBack = (page: Page) => page.getByRole('button', { name: '이전', exact: true }).click()

const choose = (page: Page, group: string, option: string) =>
  page.getByRole('radiogroup', { name: group }).getByText(option, { exact: true }).click()

async function fillScores(page: Page) {
  await choose(page, '이 일을 어떻게 하게 됐나요?', '맡게 됐어요')
  await choose(page, '다시 하고 싶은 정도', '4')
  await choose(page, '몰입도', '3')
}

async function fillCheckout(page: Page) {
  await fillScores(page)
  await page
    .getByRole('combobox', { name: /^관련 직무/ })
    .selectOption({ label: '아직 모르겠어요' })
}

test('경험을 저장하면 체크아웃 팝업이 뜨고, 필수 칸을 채워 저장하면 상세로 간다', async ({
  page,
}) => {
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await saveExperience(page)
  // 경험이 저장된 순간 임시저장은 지워진다
  expect(
    await page.evaluate(() => Object.values(sessionStorage).some((v) => v.includes('e2e 새 기록'))),
  ).toBe(false)

  await popupSave(page)
  await expect(page.getByText('하게 된 계기를 골라 주세요.')).toBeVisible()
  await expect(page.getByText('다시 하고 싶은 정도를 골라 주세요.')).toBeVisible()
  await expect(page.getByText('몰입도를 골라 주세요.')).toBeVisible()
  await expect(page.getByText(/^관련 직무를 골라 주세요/)).toBeVisible()
  await expect(page.locator('input[name=checkin-reason]').first()).toBeFocused()
  await expect(page).toHaveURL(path('/experiences/new'))

  await fillCheckout(page)
  await popupSave(page)
  await expect(page).toHaveURL(path('/experiences/6'))
  await expect(page.getByText('몰입 3 · 다시 하고 싶은 정도 4')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expectSavedOnce(page)
})

test('"나중에 하기"를 누르면 체크아웃 없이 저장된 경험의 상세로 간다', async ({ page }) => {
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await saveExperience(page)
  await later(page)
  await expect(page).toHaveURL(path('/experiences/6'))
  await expect(page.getByRole('heading', { name: TITLE })).toBeVisible()
  await expect(page.getByText(/^몰입 \d/)).toHaveCount(0)
  await expectSavedOnce(page)
})

test('팝업에 고른 값이 있으면 닫기 전에 묻고, 계속 쓰면 값이 남는다', async ({ page }) => {
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await saveExperience(page)
  await fillScores(page)
  for (const close of [() => later(page), () => page.keyboard.press('Escape')]) {
    await close()
    await page.getByRole('button', { name: '계속 작성' }).click()
    await expect(popup(page).getByRole('radio', { name: '맡게 됐어요' })).toBeChecked()
  }
  await expect(page).toHaveURL(path('/experiences/new'))
})

async function failFirstCheckout(page: Page) {
  // mock 은 요청이 네트워크로 나가지 않아, 개발 서버가 주는 mock 모듈에 "첫 체크아웃 작성만 실패"를 끼워 넣는다.
  const created = 'const created = { id: nextCheckinId++'
  await page.route('**/src/api/mock/experiences.js*', async (route) => {
    const response = await route.fetch()
    const source = await response.text()
    expect(source).toContain(created)
    const failOnce = `if (!globalThis.failedOnce) { globalThis.failedOnce = true; return error(500, 'INTERNAL_ERROR', '잠시 뒤 다시 해 주세요.') }\n`
    await route.fulfill({ response, body: source.replace(created, () => failOnce + created) })
  })
}

test('체크아웃만 실패하면 팝업에 오류가 남고, 다시 저장해도 경험은 하나다', async ({ page }) => {
  await failFirstCheckout(page)
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await saveExperience(page)
  await fillCheckout(page)
  await popupSave(page)
  await expect(popup(page).getByRole('alert')).toContainText('잠시 뒤 다시 해 주세요.')
  await expect(page).toHaveURL(path('/experiences/new'))

  await popupSave(page)
  await expect(page).toHaveURL(path('/experiences/6'))
  await expect(page.getByText('몰입 3 · 다시 하고 싶은 정도 4')).toBeVisible()
  await expectSavedOnce(page)
})

test('실험에서 온 기록은 직무를 미리 채우고, 저장 뒤 전후 비교로 돌아간다', async ({ page }) => {
  await loginAs(page, '/experiences/new?fromExperiment=3')
  await expect(page.getByLabel('한 일')).toHaveValue(/^실험: /)
  // 실험 이름이 제목에도 들어가 있어 그대로 저장할 수 있다
  const task = await page.getByLabel('한 일').inputValue()
  await expect(titleInput(page)).toHaveValue(task.split('\n')[0]!.replace('실험: ', ''))
  await page.getByRole('combobox', { name: /^종류/ }).selectOption({ index: 1 })
  await saveExperience(page)
  await expect(page.getByRole('combobox', { name: /^관련 직무/ })).toHaveValue('3')
  await fillScores(page)
  await popupSave(page)
  await expect(page).toHaveURL(path('/experiments/3/compare'))
})

test('홈 카드는 경험 기록 작성 화면으로 가고, 안내에 어느 기록인지 보인다', async ({ page }) => {
  await loginAs(page, '/experiences')
  await openScreen(page, '/')
  const notice = page.getByRole('listitem').filter({ hasText: '체크아웃이 없는 경험이 있어요' })
  await expect(notice.getByText(/^\d{2}\/\d{2} · /)).toBeVisible()
  await page.getByRole('link', { name: '경험 기록하기 →' }).click()
  await expect(page).toHaveURL(path('/experiences/new'))
})

test('새 기록은 제목을 적어야 다음 단계로 간다', async ({ page }) => {
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await titleInput(page).fill('')
  await page.getByRole('button', { name: '다음', exact: true }).click()
  await expect(page.getByText('제목을 적어 주세요.')).toBeVisible()
  await expect(titleInput(page)).toBeFocused()
  await expect(page).toHaveURL(path('/experiences/new'))
})

test('제목 없이 저장된 기록을 고칠 때는 보이는 이름이 제목 칸에 채워져 있다', async ({ page }) => {
  await loginAs(page, '/experiences')
  const first = page.locator('main').getByRole('listitem').getByRole('link').first()
  const href = (await first.getAttribute('href'))!
  // 예전처럼 제목이 빈 기록으로 바꾼다. mock 은 메모리에만 있어서 이 뒤로는 새로고침 없이 화면을 옮긴다
  await page.evaluate(async (id) => {
    const api = await import('/src/api/experiences.ts' as string)
    const record = await api.getExperience(id)
    await api.updateExperience(id, { ...record, title: '', task: '첫 줄이에요\n둘째 줄이에요' })
  }, href.split('/').pop()!)
  const heading = page.getByRole('heading', { name: '첫 줄이에요', exact: true })
  const editLink = page.getByRole('link', { name: '수정', exact: true })
  await first.click()
  await expect(heading).toBeVisible()
  await editLink.click()
  await expect(titleInput(page)).toHaveValue('첫 줄이에요')
  // 채워 두기만 한 것은 고친 것이 아니라서 묻지 않고 나간다
  await page.goBack()
  await expect(heading).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // 제목을 지우고 저장해도 빈 제목으로 남지 않는다
  await editLink.click()
  await titleInput(page).fill('')
  await nextRecordStep(page, '역량')
  await saveButton(page).click()
  await expect(page.getByText('기록이 바뀌어서 다시 분석해야 해요.')).toBeVisible()
  // 수정은 체크아웃 팝업을 띄우지 않는다
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(heading).toBeVisible()
  await editLink.click()
  await expect(titleInput(page)).toHaveValue('첫 줄이에요')
})

test('저장할 때 서버가 앞 단계 칸을 거절하면 그 단계로 돌아가 오류 칸에 초점을 둔다', async ({
  page,
}) => {
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await nextRecordStep(page, '역량')
  // 화면이 쓰는 http 의 첫 경험 저장만 제목 오류로 거절한다
  await page.evaluate(async () => {
    const source = performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => name.includes('/src/api/http.ts'))
      .pop()
    const { default: http } = await import(source as string)
    const send = http.defaults.adapter
    http.defaults.adapter = async (config: { method?: string; url?: string }) => {
      if (config.method !== 'post' || config.url !== '/experiences') return send(config)
      http.defaults.adapter = send
      const data = {
        code: 'VALIDATION_FAILED',
        message: '입력한 내용을 확인해 주세요.',
        fieldErrors: [{ field: 'title', reason: '이 제목은 쓸 수 없어요.' }],
      }
      const error = new Error('400') as Error & Record<string, unknown>
      Object.assign(error, {
        isAxiosError: true,
        config,
        response: { status: 400, data, config, headers: {} },
      })
      throw error
    }
  })
  await saveButton(page).click()
  await expect(page.getByText('이 제목은 쓸 수 없어요.')).toBeVisible()
  await expect(titleInput(page)).toBeFocused()
  await titleInput(page).fill(TITLE)
  await saveExperience(page)
  await later(page)
  await expect(page).toHaveURL(path('/experiences/6'))
})

test('역량은 직무 탭 하나씩 보이고, 검색 결과를 눌러 더한 뒤 "혼자"를 고른다', async ({ page }) => {
  await loginAs(page, '/experiences/new')
  await fillExperience(page)
  await nextRecordStep(page, '역량')
  const tabs = page.getByRole('group', { name: '직무별 역량' })
  await expect(tabs.locator('[aria-pressed=true]')).toHaveCount(1)
  await tabs.getByRole('button').nth(1).click()
  await expect(tabs.getByRole('button').nth(1)).toHaveAttribute('aria-pressed', 'true')

  const list = page.getByRole('list', { name: '고를 수 있는 역량' })
  await page.getByRole('searchbox', { name: '역량 검색' }).fill('SQL')
  await expect(tabs).toHaveCount(0)
  await list.getByRole('button', { name: /SQL/ }).first().click()

  // 참여 수준을 안 고르면 저장하지 않는다
  await saveButton(page).click()
  await expect(page.getByText(/참여 수준을 골라 주세요/)).toBeVisible()
  await page
    .getByRole('radiogroup', { name: /SQL.*참여 수준/ })
    .getByText('혼자')
    .click()
  await expect(page.getByRole('radio', { name: '혼자' })).toBeChecked()
  await goBack(page)
  await expect(titleInput(page)).toHaveValue(TITLE)
})

test('수정 화면을 연 채 AI 추천 알림 주소로 오면 쓰던 글을 두고 역량 단계로 간다', async ({
  page,
}) => {
  await loginAs(page, '/experiences/5/edit')
  await titleInput(page).fill('고치던 제목')
  const current = page.getByRole('list', { name: '작성 단계' }).locator('[aria-current=step]')
  const openFromNotification = () =>
    page.evaluate(async () => {
      const root = document.querySelector('#app') as unknown as {
        __vue_app__: {
          config: { globalProperties: { $router: { push: (to: string) => Promise<unknown> } } }
        }
      }
      await root.__vue_app__.config.globalProperties.$router.push('/experiences/5/edit?step=2')
    })
  // 한 번 본 알림을 다시 눌러도 똑같이 움직인다
  for (let i = 0; i < 2; i++) {
    await expect(current).toContainText('한 일')
    await openFromNotification()
    await expect(current).toContainText('역량')
    await expect(page).toHaveURL(path('/experiences/5/edit'))
    await goBack(page)
    await expect(titleInput(page)).toHaveValue('고치던 제목')
  }
})
