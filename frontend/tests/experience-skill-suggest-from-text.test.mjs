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

test('저장 전 추천: 버튼이 새 기록에서도 눌리고 한도를 알린다. 연락처 주의는 한 일 칸에만 있다', () => {
  const src = read('src/features/experience/components/CompetencyTagEditor.vue')
  assert.doesNotMatch(src, /:disabled="props\.experienceId === null"/)
  assert.match(src, /하루 AI 한도 1회/)
  assert.doesNotMatch(src, /AI_INPUT_NOTICE/)
  const fields = read('src/features/experience/components/ExperienceFormFields.vue')
  assert.match(fields, /:hint="AI_INPUT_NOTICE"/)
})

test('저장 전 추천: 폼이 종류·제목·한 일을 draft 로 넘긴다', () => {
  const src = read('src/views/record/ExperienceFormView.vue')
  assert.match(src, /:draft="skillDraft"/)
})

test('저장 전/후 안내문이 갈린다', () => {
  const sug = read('src/features/experience/components/AiCompetencySuggestions.vue')
  assert.match(
    sug,
    /v-if="isDraft"[^>]*>\s*고른 태그는 저장하면 경험에 붙어요\. 저장 전에는 언제든 뺄 수 있어요\./,
  )
  assert.match(sug, /v-else[^>]*>\s*확정한 역량은[^<]*확정한 태그는 되돌릴 수 없어요/)
  const ed = read('src/features/experience/components/CompetencyTagEditor.vue')
  assert.match(ed, /:is-draft="props\.experienceId === null"/)
})
