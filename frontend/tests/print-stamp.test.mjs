import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { formatPrintStamp, stampPrintTime } from '../src/utils/printStamp.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('인쇄 시각은 이 기기의 지금 시각을 YYYY.MM.DD HH:mm 24시간제로 만든다', () => {
  assert.equal(formatPrintStamp(new Date(2026, 11, 12, 23, 5)), '2026.12.12 23:05')
  assert.equal(formatPrintStamp(new Date(2026, 0, 3, 9, 7)), '2026.01.03 09:07') // 한 자리는 0 으로 채운다
  assert.equal(formatPrintStamp(new Date(2026, 11, 12, 18, 12)), '2026.12.12 18:12') // 오후 6:12 가 아니다
})

test('자정 직후는 24:05 가 아니라 00:05 이고 날짜는 다음 날이다', () => {
  assert.equal(formatPrintStamp(new Date(2026, 11, 13, 0, 5)), '2026.12.13 00:05')
})

test('stampPrintTime 은 <time> 에 시각을 동기로 쓰고, 요소가 없으면 아무 일도 없다', () => {
  const el = { textContent: '', dateTime: '' }
  const now = new Date(2026, 11, 12, 23, 5)
  stampPrintTime(el, now)
  assert.equal(el.textContent, '2026.12.12 23:05') // 같은 줄에서 바로 읽힌다(ref·nextTick 을 거치지 않는다)
  assert.equal(el.dateTime, now.toISOString())
  stampPrintTime(null, now) // 카드가 안 그려진 상태
  // 두 번째 인쇄 때는 새 시각으로 바뀐다
  stampPrintTime(el, new Date(2026, 11, 12, 23, 9))
  assert.equal(el.textContent, '2026.12.12 23:09')
})

test('머리글은 beforeprint 때 갱신되고(Ctrl+P 포함), 화면에는 없으며 카드 높이를 늘리지 않는다', () => {
  const composable = read('../src/features/analysis/composables/useRoleCard.ts')
  assert.match(composable, /addEventListener\('beforeprint', stampNow\)/)
  assert.match(composable, /removeEventListener\('beforeprint', stampNow\)/)
  // 인쇄 버튼 쪽에서 시각을 따로 정하지 않는다: printCard 는 window.print() 만 부른다(beforeprint 가 알아서 일어난다).
  assert.match(composable, /function printCard\(\) \{\s*window\.print\(\)\s*\}/)

  const view = read('../src/views/record/RoleCardView.vue')
  const header = view.match(/class="([^"]*)"\s*>\s*<time ref="printStampEl"/)?.[1] ?? ''
  assert.match(header, /(^|\s)hidden(\s|$)/) // 화면에서는 숨김
  assert.match(header, /print:flex/)
  assert.match(header, /print:absolute/) // 흐름에서 빠져 카드 높이 예산(A4 한 쪽)을 건드리지 않는다
  assert.match(view, /print:relative/)
  assert.match(view, /<span class="font-bold">Fitroute<\/span>/)
  // 시각 글자는 템플릿이 아니라 stampPrintTime 만 쓴다(Vue 가 덮어쓰지 않는다)
  assert.doesNotMatch(view, /<time ref="printStampEl"[^>]*>[^<]+<\/time>/)
})

test('카드 안 fitroute 는 인쇄할 때만 숨겨 머리글의 Fitroute 와 겹치지 않는다', () => {
  const preview = read('../src/components/analysis/RoleCardPreview.vue')
  assert.match(preview, /<span class="[^"]*print:hidden[^"]*">Fitroute<\/span>/)
})
