import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/21 다 같이 수정: 팀 공유 기록의 피드백 글 칸이 처음부터 펼쳐져 있고, 등록하면 빈 칸이 다시 생겼다.
// 이제 "피드백 작성하기" 버튼을 눌러야 글 칸이 열리고, 등록에 성공하거나 취소하면 닫힌다.
// 컴포넌트는 http 클라이언트를 끌어와 시험에서 바로 부를 수 없어 글자로 확인한다(feedback-edit.test.mjs 와 같은 방식).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const writer = read('src/components/team/SharedFeedbackWriter.vue')
const item = read('src/components/team/TeamSharedItem.vue')
const composable = read('src/features/team/composables/useSharedFeedback.ts')

test('처음에는 버튼만 보이고, 누르면 취소할 수 있는 글 칸이 열린다', () => {
  assert.match(writer, /<FeedbackForm\s+v-if="isOpen"[\s\S]*?cancelable[\s\S]*?@cancel="emit\('cancel'\)"/)
  assert.match(writer, /v-else[\s\S]*?<BaseButton[^>]*@click="emit\('open'\)"/)
  assert.match(writer, /'피드백 작성하기'/)
  // 취소해도 쓰던 글이 남아 있으면 버튼이 이어 쓰기로 알린다
  assert.match(writer, /draft \? '피드백 이어 쓰기' : '피드백 작성하기'/)
})

test('공유 줄은 열림 상태·열기·취소·등록을 composable 에 잇는다', () => {
  assert.match(
    item,
    /<SharedFeedbackWriter[\s\S]*?:is-open="f\.composing\.value"[\s\S]*?@open="f\.openComposer"[\s\S]*?@cancel="f\.closeComposer"[\s\S]*?@submit="f\.onSubmit"/,
  )
  assert.doesNotMatch(item, /<FeedbackForm/)
})

test('등록에 성공하면 글 칸을 닫고, 실패하면 열어 둔다', () => {
  const submit = composable.match(/async function onSubmit\(\) \{([\s\S]*?)\n {2}\}/)?.[1] ?? ''
  const success = submit.slice(submit.indexOf('try {'), submit.indexOf('} catch'))
  const failure = submit.slice(submit.indexOf('} catch'))
  assert.match(success, /draft\.value = ''\s*composing\.value = false/)
  assert.doesNotMatch(failure, /composing\.value = false/)
})

test('취소는 닫기만 하고 쓰던 글은 지우지 않는다(저장 중에는 닫지 않는다)', () => {
  const close = composable.match(/function closeComposer\(\) \{([\s\S]*?)\n {2}\}/)?.[1] ?? ''
  assert.match(close, /if \(saving\.value\) return/)
  assert.match(close, /composing\.value = false/)
  assert.doesNotMatch(close, /draft\.value =/)
})

test('글 칸이 닫히면 작성하기 버튼으로 초점을 돌린다', () => {
  assert.match(writer, /if \(now \|\| !before\) return\s*await nextTick\(\)\s*opener\.value\?\.querySelector\('button'\)\?\.focus\(\)/)
})
