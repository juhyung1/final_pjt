import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 스크랩 저장 이유 선택지(S-20·S-21). postings.ts 는 http 클라이언트를 끌어와 시험에서 바로 읽을 수 없어 글자로 확인한다.
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const postings = read('../src/api/postings.ts')
const reasonInput = read('../src/components/posting/ScrapReasonInput.vue')

function reasonOptions() {
  const match = postings.match(/SCRAP_REASON_OPTIONS: string\[\] = \[([^\]]*)\]/)
  assert.ok(match, 'SCRAP_REASON_OPTIONS 를 찾지 못했다')
  return [...match[1].matchAll(/'([^']*)'/g)].map((m) => m[1])
}

test('저장 이유 선택지는 지원 상태 "지원 예정"과 겹치지 않는다', () => {
  const options = reasonOptions()
  assert.deepEqual(options, ['나중에 지원할 후보', '요구 역량 참고', '회사·직무 관심'])
  assert.ok(!options.includes('지원 예정'))
})

test('지원 상태 PLANNED 의 이름은 그대로 "지원 예정"이다', () => {
  assert.match(read('../src/api/applicationRules.ts'), /value: 'PLANNED', label: '지원 예정'/)
})

test('선택지에 없는 예전 저장 이유는 "기타"로 열려 글자가 그대로 남는다', () => {
  // 예전에 "지원 예정"으로 저장한 스크랩: 선택지에 없으면 기타 + 그 글. 값을 새 문구로 바꿔 넣지 않는다.
  assert.match(reasonInput, /SCRAP_REASON_OPTIONS\.includes\(text\)/)
  assert.match(reasonInput, /choice\.value = OTHER\s*\n\s*other\.value = text/)
  assert.doesNotMatch(reasonInput, /지원 예정/)
})

test('서버는 저장 이유의 값 목록을 검사하지 않고 빈 값과 50자 초과만 막는다', () => {
  const controller = read(
    '../../backend/src/main/java/com/ssafy/jobslab/domain/posting/ScrapController.java',
  )
  assert.match(controller, /record Edit\(@NotBlank @Size\(max=50\) String reason/)
  assert.doesNotMatch(controller, /지원 예정|나중에 지원할 후보/)
})

// 12/21 QA: 기타를 고르면 그 내용이 저장 이유라 필수다. 다른 입력칸(BaseField)과 같은 * 표시를 단다.
test('기타 입력칸은 필수 표시(*)·required 를 달고, 고르면 초점이 옮겨 간다', () => {
  assert.match(reasonInput, /<BaseField v-if="isOther" :id="otherId" label="기타 내용" required>/)
  assert.match(reasonInput, /\brequired\s+aria-required="true"/)
  assert.match(reasonInput, /:aria-invalid="otherInvalid \? 'true' : undefined"/)
  assert.match(reasonInput, /if \(value === OTHER\) nextTick\(\(\) => otherInput\.value\?\.focus\(\)\)/)
  assert.doesNotMatch(reasonInput, />입력<\/label>/)
})
