import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('저장 전 추천: 경험 id 가 없으면 입력한 글을 experienceText 로 보낸다', () => {
  const src = read('src/features/experience/composables/useAiCompetencySuggestions.ts')
  assert.match(src, /experienceText: trimmed/)
  assert.match(src, /MIN_DRAFT_CHARS = 10/)
  assert.match(src, /MAX_DRAFT_CHARS = 3000/)
})

test('저장 전 추천: 버튼이 새 기록에서도 눌리고 개인정보 안내를 보인다', () => {
  const src = read('src/features/experience/components/CompetencyTagEditor.vue')
  assert.doesNotMatch(src, /:disabled="props\.experienceId === null"/)
  assert.match(src, /AI_INPUT_NOTICE/)
})

test('저장 전 추천: 폼이 종류·제목·한 일을 draft 로 넘긴다', () => {
  const src = read('src/views/record/ExperienceFormView.vue')
  assert.match(src, /:draft="skillDraft"/)
})
