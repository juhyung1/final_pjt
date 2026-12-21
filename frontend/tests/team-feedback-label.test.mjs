import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

// 12/21 QA 2차 3번: 팀 공유 기록 줄의 "펼치기"와 "피드백 N"이 한 버튼 안에 있어 "피드백"도 눌렀다.
// "피드백 N"은 개수만 알리는 글자로 두고, 누를 수 있는 것은 펼치기·접기 버튼 하나뿐이다.
// 컴포넌트는 http 클라이언트를 끌어와 시험에서 바로 부를 수 없어 글자로 확인한다(feedback-edit.test.mjs 와 같은 방식).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const item = read('src/components/team/TeamSharedItem.vue')
const template = item.slice(item.indexOf('<template>'))

test('공유 기록 줄: 버튼 안에는 펼치기·접기 글자만 있고 "피드백 N"은 버튼 밖 글자다', () => {
  const buttons = [...template.matchAll(/<button\b[\s\S]*?<\/button>/g)].map((m) => m[0])
  assert.equal(buttons.length, 1)
  assert.match(buttons[0], /@click="f\.toggle"/)
  assert.match(buttons[0], /\{\{ open \? '접기' : '펼치기' \}\}/)
  assert.doesNotMatch(buttons[0], /피드백/)
  assert.match(template, /<span class="text-ink-muted">피드백 \{\{ f\.count\.value \}\}<\/span>/)
})

test('공유 기록 줄: "피드백 N" 글자에는 누르기·커서·초점 설정이 없다', () => {
  const label = template.match(/<[^>]*>\s*피드백 \{\{ f\.count\.value \}\}/)?.[0] ?? ''
  assert.match(label, /^<span /)
  assert.doesNotMatch(label, /@click|cursor-|hover:|tabindex|role=|aria-expanded|opacity-|disabled/)
})

test('공유 기록 줄: 펼치기 동작(토글·알림 해시로 펼침)은 그대로다', () => {
  assert.match(template, /:aria-expanded="open"[\s\S]*?:aria-controls="f\.panelId"/)
  assert.match(item, /f\.openAndRefresh\(\)/)
})
