import assert from 'node:assert/strict'
import test from 'node:test'
import { formatMonthDayTime } from '../src/utils/formatDate.ts'

// 서버는 시간대 표시 없는 KST 시각(예 2026-12-08T17:57:27)을 준다. 문자열 그대로 읽어 브라우저 시간대에 흔들리지 않아야 한다.
test('시간대 없는 값은 적힌 그대로 N월 N일 HH:MM 으로 바꾼다', () => {
  assert.equal(formatMonthDayTime('2026-12-08T17:57:27'), '12월 8일 17:57')
})

test('소수 초가 붙어도 같은 결과다', () => {
  assert.equal(formatMonthDayTime('2026-12-08T17:57:27.123456'), '12월 8일 17:57')
})

test('초가 없는 값과 공백으로 나뉜 값도 읽는다', () => {
  assert.equal(formatMonthDayTime('2026-12-08T17:57'), '12월 8일 17:57')
  assert.equal(formatMonthDayTime('2026-12-08 17:57:27'), '12월 8일 17:57')
})

test('자정과 한 자리 월·일은 월·일 앞에 0 을 붙이지 않고 시·분은 두 자리로 둔다', () => {
  assert.equal(formatMonthDayTime('2026-01-02T00:00:00'), '1월 2일 00:00')
  assert.equal(formatMonthDayTime('2026-09-05T09:05:07'), '9월 5일 09:05')
})

test('비어 있거나 읽을 수 없으면 null 이다', () => {
  assert.equal(formatMonthDayTime(null), null)
  assert.equal(formatMonthDayTime(undefined), null)
  assert.equal(formatMonthDayTime(''), null)
  assert.equal(formatMonthDayTime('어제'), null)
  assert.equal(formatMonthDayTime('2026-13-45'), null)
})
