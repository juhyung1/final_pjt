import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const src = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

// 390 폭 QA(m5·m40·m41): 화면 모양은 브라우저에서 확인하고, 여기서는 반응형 분기가 빠지지 않았는지만 지킨다.
test('공고 검색 placeholder 는 390 폭에서 잘리지 않을 만큼 짧다', () => {
  const view = src('../src/views/job/PostingListView.vue')
  assert.match(view, /placeholder="검색어 \(예: 백엔드\)"/)
  assert.doesNotMatch(view, /백엔드 신입\)"/)
})

test('직무별 변화는 md 미만에서 카드 목록, md 이상에서 표로 같은 데이터를 보여 준다', () => {
  const table = src('../src/components/experiment/CompareRolesTable.vue')
  assert.match(table, /<ul[^>]*md:hidden/)
  assert.match(table, /<div class="hidden overflow-x-auto md:block">/)
  // 카드와 표가 같은 roles 배열과 같은 변환 함수를 쓴다.
  assert.equal(
    (table.match(/v-for="\{ role, highlighted, unchanged, now \} in rows"/g) ?? []).length,
    2,
  )
  assert.equal((table.match(/v-bind="role\.preference"/g) ?? []).length, 2)
})

test('분석 기간 날짜 칸은 좁은 화면에서 폭을 나눠 쓰고 md 부터 140px 고정이다', () => {
  const picker = src('../src/components/analysis/PeriodPicker.vue')
  assert.doesNotMatch(picker, /<div class="w-35">/)
  assert.equal((picker.match(/min-w-0 flex-1 md:w-35 md:flex-none/g) ?? []).length, 2)
})

test('근거 부족 줄은 좁은 화면에서 설명을 다음 줄 전체 폭에 둔다', () => {
  const list = src('../src/components/analysis/QuadrantHoldList.vue')
  assert.match(list, /flex-wrap/)
  assert.match(list, /basis-full[^"]*md:flex-1 md:basis-0/)
})
