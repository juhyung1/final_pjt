import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { validateAdminPostingForm } from '../src/features/admin/adminPostingRules.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const filled = () => ({
  title: 't',
  company: 'c',
  jobRoleId: 1,
  careerCondition: 'ANY',
  sourceUrl: 'https://a.co/x',
  body: '본문',
  publishedAt: '',
  expiresAt: '2099-01-01',
  alwaysOpen: false,
  evalSplit: 'NONE',
})

test('공고 폼: 필수 칸을 모두 채우면 게시일 없이도 통과한다', () => {
  assert.deepEqual(validateAdminPostingForm(filled()), {})
})

test('공고 폼: 본문은 공백만 있어도 비어 있는 것으로 본다', () => {
  assert.equal(validateAdminPostingForm({ ...filled(), body: '' }).body, '본문을 입력해 주세요.')
  assert.equal(validateAdminPostingForm({ ...filled(), body: ' \n ' }).body, '본문을 입력해 주세요.')
})

test('공고 폼: 마감일은 상시 채용이 아니면 필수다', () => {
  const errors = validateAdminPostingForm({ ...filled(), expiresAt: '' })
  assert.equal(errors.expiresAt, '마감일을 입력하거나 상시 채용을 선택해 주세요.')
})

test('공고 폼: 상시 채용이면 마감일 없이 통과하고 날짜 순서는 보지 않는다', () => {
  assert.deepEqual(validateAdminPostingForm({ ...filled(), expiresAt: '', alwaysOpen: true }), {})
  assert.deepEqual(
    validateAdminPostingForm({ ...filled(), alwaysOpen: true, publishedAt: '2099-02-01', expiresAt: '2099-01-01' }),
    {},
  )
})

test('공고 폼: 마감일이 게시일보다 빠른 경우는 둘 다 있을 때만 막는다', () => {
  assert.equal(
    validateAdminPostingForm({ ...filled(), publishedAt: '2099-02-01' }).expiresAt,
    '마감일은 게시일보다 빠를 수 없어요.',
  )
  assert.deepEqual(validateAdminPostingForm({ ...filled(), publishedAt: '2099-01-01' }), {})
})

test('폼 화면: 게시일은 필수 표시가 없고 마감일은 상시 채용이면 꺼진다', () => {
  const modal = read('src/features/admin/components/AdminPostingFormModal.vue')
  assert.doesNotMatch(modal, /label="게시일"[^>]*required/)
  assert.match(modal, /label="마감일"[\s\S]*:required="!form\.alwaysOpen"[\s\S]*:disabled="form\.alwaysOpen"/)
  assert.match(modal, /v-model="form\.alwaysOpen"/)
})

test('폼 상태: 마감일이 없는 공고는 상시 채용으로 열고 보낼 때 마감일을 비운다', () => {
  const src = read('src/features/admin/composables/useAdminPostings.ts')
  assert.match(src, /alwaysOpen: data\.expiresAt == null/)
  assert.match(src, /expiresAt: form\.alwaysOpen \? null : textOrNull\(form\.expiresAt\)/)
  assert.match(src, /alwaysOpen: form\.alwaysOpen/)
})
