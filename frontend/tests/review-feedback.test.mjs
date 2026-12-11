import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { reviewToastMessage } from '../src/features/admin/requirementReviewToast.ts'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('승인하면 승인 탭에서 볼 수 있다고 알린다', () => {
  const m = reviewToastMessage('APPROVED', 'Docker')
  assert.equal(m.title, '승인했어요')
  assert.match(m.description, /"Docker"은 "승인" 탭/)
})

test('수정해서 승인하면 수정 승인 탭을 알린다', () => {
  const m = reviewToastMessage('EDITED', 'SQL')
  assert.equal(m.title, '수정해서 승인했어요')
  assert.match(m.description, /"수정 승인" 탭/)
})

test('제외하면 제외 탭에서 다시 승인할 수 있다고 알린다(대기로 되돌리는 API 는 없다)', () => {
  const m = reviewToastMessage('EXCLUDED', '협업')
  assert.equal(m.title, '제외했어요')
  assert.match(m.description, /"제외" 탭에서 다시 승인/)
})

test('이름이 없으면 "이 항목"으로 말한다', () => {
  assert.match(reviewToastMessage('APPROVED', '').description, /^이 항목은/)
})

test('검수 처리가 성공하면 토스트를 띄우고, 수정 폼 높이를 고정한다', () => {
  const src = read('src/features/admin/composables/useRequirementReview.ts')
  assert.match(src, /showToast\(\{[\s\S]*reviewToastMessage\(saved\.reviewStatus/)
  assert.match(read('src/features/admin/components/RequirementEditForm.vue'), /md:min-h-28/)
})
