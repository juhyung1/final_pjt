import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

// QA2: 역량 태그를 먼저 저장하지 않아도 경험을 저장하고 AI 역량 추천을 받을 수 있다.
test('경험 검증: 태그 0개를 막지 않고, 고른 태그의 중복·수준만 검사한다', () => {
  const src = read('src/api/experiences.ts')
  assert.doesNotMatch(src, /tags\.length === 0/)
  assert.doesNotMatch(src, /1개 이상 추가해 주세요/)
  assert.match(src, /이미 고른 역량이에요/)
  assert.match(src, /역량마다 참여 수준을 골라 주세요/)
})

test('태그 영역: 필수 표시(*)가 없고 태그 없이 저장해도 된다고 안내한다', () => {
  const src = read('src/features/experience/components/CompetencyTagEditor.vue')
  assert.doesNotMatch(src, /aria-hidden="true">\*</)
  assert.match(src, /없어도 저장할 수 있어요/)
  assert.match(src, /역량 태그 없이 먼저 저장해도 돼요/)
})
