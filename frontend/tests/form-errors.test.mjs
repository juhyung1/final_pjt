import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  EVAL_EXTRACT_REASON,
  extractDisabledReason,
  validateAdminPostingForm,
} from '../src/features/admin/adminPostingRules.ts'
import { refreshShownError } from '../src/utils/fieldValidation.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const blank = () => ({
  title: '',
  company: '',
  jobRoleId: '',
  careerCondition: 'ANY',
  sourceUrl: '',
  body: '',
  publishedAt: '',
  expiresAt: '',
  alwaysOpen: false,
  evalSplit: 'NONE',
})
// 필수 칸(본문·원문 링크·마감일)까지 채운 폼
const filled = () => ({
  ...blank(),
  title: 't',
  company: 'c',
  jobRoleId: 1,
  body: '본문',
  sourceUrl: 'https://a.co/x',
  expiresAt: '2099-01-01',
})

test('공고 폼: 빈 제출은 서버가 요구하는 칸마다 오류를 돌려준다', () => {
  const errors = validateAdminPostingForm(blank())
  assert.deepEqual(Object.keys(errors).sort(), ['body', 'company', 'expiresAt', 'jobRoleId', 'sourceUrl', 'title'])
  assert.equal(errors.title, '제목을 입력해 주세요.')
  assert.equal(errors.company, '회사를 입력해 주세요.')
  assert.equal(errors.jobRoleId, '직무를 골라 주세요.')
})

test('공고 폼: 제목·회사는 공백만 있으면 비어 있는 것으로 본다', () => {
  const errors = validateAdminPostingForm({ ...blank(), title: '   ', company: ' ', jobRoleId: 3 })
  assert.deepEqual(Object.keys(errors).sort(), ['body', 'company', 'expiresAt', 'sourceUrl', 'title'])
})

test('공고 폼: 255자를 넘기면 칸별로 알린다', () => {
  const errors = validateAdminPostingForm({
    ...blank(),
    title: 'a'.repeat(256),
    company: 'b'.repeat(256),
    jobRoleId: 1,
  })
  assert.match(errors.title, /255자 이하/)
  assert.match(errors.company, /255자 이하/)
})

test('공고 폼: 원문 링크는 필수이고 http(s) 주소여야 한다', () => {
  const ok = filled()
  assert.deepEqual(validateAdminPostingForm(ok), {})
  assert.equal(validateAdminPostingForm({ ...ok, sourceUrl: '  ' }).sourceUrl, '원문 링크를 입력해 주세요.')
  assert.equal(
    validateAdminPostingForm({ ...ok, sourceUrl: 'ftp://a.co' }).sourceUrl,
    '올바른 공고 원문 URL을 입력해 주세요.',
  )
  assert.ok(validateAdminPostingForm({ ...ok, sourceUrl: 'abc' }).sourceUrl)
})

test('공고 폼: 마감일이 게시일보다 빠르면 마감일 칸에 알린다', () => {
  const ok = filled()
  const errors = validateAdminPostingForm({ ...ok, publishedAt: '2026-12-10', expiresAt: '2026-12-01' })
  assert.equal(errors.expiresAt, '마감일은 게시일보다 빠를 수 없어요.')
  assert.deepEqual(
    validateAdminPostingForm({ ...ok, publishedAt: '2026-12-10', expiresAt: '2026-12-10' }),
    {},
  )
})

test('평가용 공고만 AI 추출이 막히고 이유가 나온다', () => {
  assert.equal(extractDisabledReason('EVAL'), EVAL_EXTRACT_REASON)
  assert.equal(extractDisabledReason('TUNE'), '')
  assert.equal(extractDisabledReason('NONE'), '')
  assert.equal(extractDisabledReason(null), '')
  const row = read('src/features/admin/components/AdminPostingRow.vue')
  assert.match(row, /:disabled="aiBusy \|\| Boolean\(extractReason\)"/)
  assert.match(row, /:disabled-reason="extractReason \|\| undefined"/)
})

test('refreshShownError: 오류가 보이던 칸만 다시 검사한 결과로 바꾼다', () => {
  assert.equal(refreshShownError('피드백을 적어 주세요.', ''), '')
  assert.equal(refreshShownError('피드백을 적어 주세요.', '너무 길어요'), '너무 길어요')
  assert.equal(refreshShownError('', '너무 길어요'), '')
})

test('입력을 고치면 그 칸 오류가 바로 지워지도록 폼마다 연결돼 있다', () => {
  assert.match(read('src/features/admin/composables/useChallengeCreateForm.ts'), /refreshShownErrors\(errors, collectErrors\(\), changed\)/)
  assert.match(read('src/features/team/composables/useSharedFeedback.ts'), /watch\(draft,[\s\S]*refreshShownError\(/)
  const setup = read('src/components/team/TeamSetup.vue')
  assert.match(setup, /watch\(name,[\s\S]*refreshShownError\(nameError/)
  assert.match(setup, /watch\(code,[\s\S]*refreshShownError\(codeError/)
  assert.match(read('src/features/admin/composables/useAdminPostings.ts'), /refreshShownErrors\(errors\.value, validateAdminPostingForm\(after\), changed\)/)
})

test('거절한 이미지의 문구는 입력칸 관찰자가 지우지 않는다', () => {
  // 이미지 오류는 useChallengeImage 가 따로 갖는다. 입력칸 검사(collectErrors·관찰자)는 이미지를 보지 않는다.
  const form = read('src/features/admin/composables/useChallengeCreateForm.ts')
  assert.doesNotMatch(form, /errors\.image|found\.image/)
  const image = read('src/features/admin/composables/useChallengeImage.ts')
  assert.match(image, /const message = imageError\(next\)\s+error\.value = message/)
  assert.match(image, /function clear\(\) \{[^}]*error\.value = ''/)
})

test('회원 검색 칸 안내는 닉네임과 아이디를 함께 말한다', () => {
  assert.match(read('src/views/admin/AdminUserView.vue'), /placeholder="닉네임·아이디 검색"/)
})