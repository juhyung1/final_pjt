import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { dutyChips, MAX_DUTY_CHIPS } from '../src/features/posting/dutiesCard.ts'
import { summaryResultText } from '../src/features/admin/adminSummaryText.ts'

const req = (name, requirementType) => ({ id: 1, name, competencyName: name, requirementType })

test('요구 역량 칩은 같은 이름을 합치고 필수를 먼저 둔다', () => {
  const chips = dutyChips([req('SQL', 'PREFERRED'), req('협업', 'REQUIRED'), req('SQL', 'REQUIRED'), req(' ', 'REQUIRED')])
  assert.deepEqual(chips, [
    { name: 'SQL', required: true },
    { name: '협업', required: true },
  ])
})

test('요구 역량 칩은 최대 개수를 넘기지 않는다', () => {
  const many = Array.from({ length: 20 }, (_, i) => req(`역량${i}`, 'PREFERRED'))
  assert.equal(dutyChips(many).length, MAX_DUTY_CHIPS)
  assert.deepEqual(dutyChips([]), [])
})

test('요약 생성 결과 문구', () => {
  assert.equal(summaryResultText({ requested: 0, generated: 0, failed: 0 }), '요약이 필요한 공고가 없어요.')
  assert.equal(summaryResultText({ requested: 5, generated: 5, failed: 0 }), '5건 중 5건을 만들었어요.')
  assert.match(summaryResultText({ requested: 5, generated: 3, failed: 2 }), /2건은 실패/)
})

// --- 상세 요강 원문 모양·굵게, 요구 역량 인용 접기(WT-07) ---
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('주요 업무 카드는 원문을 나눠 그리고 접기를 유지하며 v-html 을 쓰지 않는다', () => {
  const card = read('../src/components/posting/PostingDutiesCard.vue')
  assert.match(card, /highlightRanges\(props\.body, props\.requirements, props\.terms\)/)
  assert.match(card, /<BaseClampText[^>]*:text="body">\s*<PostingDutyBody :body="body" :ranges="ranges" \/>/)
  const body = read('../src/components/posting/PostingDutyBody.vue')
  assert.match(body, /parseDutyBody\(body\)/)
  assert.doesNotMatch(body + card, /v-html=/)
  // 접기(line-clamp)가 줄을 세려면 flex·grid 로 쌓지 않아야 한다
  assert.doesNotMatch(body, /class="[^"]*\b(flex|grid)\b/)
})

test('요구 역량 원문 인용은 3줄로 접고, BaseClampText 기본은 6줄이다', () => {
  const clamp = read('../src/components/common/BaseClampText.vue')
  assert.match(clamp, /lines = 6 \} = defineProps<Props>\(\)/)
  assert.match(clamp, /\{ 2: 'line-clamp-2', 3: 'line-clamp-3', 6: 'line-clamp-6' \} as const/)
  assert.match(
    read('../src/components/posting/RequirementCard.vue'),
    /<BaseClampText [^>]*:text="item\.quote" :lines="3">/,
  )
})
