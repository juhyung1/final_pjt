import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  clampDate,
  dayKeyTarget,
  isOutOfRange,
  listKeyTarget,
  localToday,
  parseDateText,
  pickerRange,
  popupPosition,
  shiftDateMonth,
  yearOptions,
} from '../src/utils/dateInput.ts'

// 날짜 칸(BaseDateInput)과 날짜 선택 창의 계산. 브라우저 동작은 e2e/date-picker.spec.ts 가 본다.

test('치는 중에는 다 친 모양만 날짜로 본다', () => {
  assert.equal(parseDateText('2026-12-22'), '2026-12-22')
  assert.equal(parseDateText('20261222'), '2026-12-22')
  assert.equal(parseDateText(''), '')
  assert.equal(parseDateText('   '), '')
  for (const text of ['2026', '2026-12', '2026-1-2', '202612', '2026122', '내일']) {
    assert.equal(parseDateText(text), null, text)
  }
})

test('칸을 벗어날 때는 느슨한 모양도 YYYY-MM-DD 로 바꾼다', () => {
  for (const text of ['2026-1-5', '2026.01.05', '2026/1/5', '2026. 1. 5.', ' 2026-01-05 ']) {
    assert.equal(parseDateText(text, { loose: true }), '2026-01-05', text)
  }
  for (const text of ['2026-1', '26-01-05', '2026-01-055', '01/05/2026']) {
    assert.equal(parseDateText(text, { loose: true }), null, text)
  }
})

test('없는 날짜는 날짜가 아니다', () => {
  for (const text of ['2026-02-29', '2026-13-01', '2026-00-10', '2026-04-31', '0026-01-01']) {
    assert.equal(parseDateText(text, { loose: true }), null, text)
  }
  assert.equal(parseDateText('2028-02-29'), '2028-02-29')
})

test('범위 밖 판정과 끌어오기: min·max 가 비면 그쪽은 제한이 없다', () => {
  assert.equal(isOutOfRange('1999-12-31', '2000-01-01', '2100-12-31'), true)
  assert.equal(isOutOfRange('2101-01-01', '2000-01-01', '2100-12-31'), true)
  assert.equal(isOutOfRange('2000-01-01', '2000-01-01', '2000-01-01'), false)
  assert.equal(isOutOfRange('1900-01-01'), false)
  assert.equal(isOutOfRange('', '2000-01-01'), false)
  assert.equal(clampDate('1999-01-01', '2000-01-01'), '2000-01-01')
  assert.equal(clampDate('2027-01-01', '', '2026-12-22'), '2026-12-22')
})

test('달 옮기기는 없는 날을 말일로 당긴다', () => {
  assert.equal(shiftDateMonth('2026-01-31', 1), '2026-02-28')
  assert.equal(shiftDateMonth('2028-02-29', 12), '2029-02-28')
  assert.equal(shiftDateMonth('2026-01-15', -1), '2025-12-15')
})

test('날짜 격자 키: 방향키·Home·End·PageUp/Down(Shift 는 1년)', () => {
  const day = '2026-12-23' // 수요일
  assert.equal(dayKeyTarget(day, 'ArrowLeft'), '2026-12-22')
  assert.equal(dayKeyTarget(day, 'ArrowRight'), '2026-12-24')
  assert.equal(dayKeyTarget(day, 'ArrowUp'), '2026-12-16')
  assert.equal(dayKeyTarget(day, 'ArrowDown'), '2026-12-30')
  assert.equal(dayKeyTarget(day, 'Home'), '2026-12-21')
  assert.equal(dayKeyTarget(day, 'End'), '2026-12-27')
  assert.equal(dayKeyTarget(day, 'PageUp'), '2026-11-23')
  assert.equal(dayKeyTarget(day, 'PageDown'), '2027-01-23')
  assert.equal(dayKeyTarget(day, 'PageUp', true), '2025-12-23')
  assert.equal(dayKeyTarget(day, 'Enter'), null)
})

test('연도·월 격자 키는 3열로 옮기고 끝에서 멈춘다', () => {
  assert.equal(listKeyTarget(4, 'ArrowUp', 3, 12), 1)
  assert.equal(listKeyTarget(4, 'ArrowDown', 3, 12), 7)
  assert.equal(listKeyTarget(0, 'ArrowLeft', 3, 12), 0)
  assert.equal(listKeyTarget(11, 'ArrowRight', 3, 12), 11)
  assert.equal(listKeyTarget(50, 'PageDown', 3, 101), 62)
  assert.equal(listKeyTarget(50, 'Home', 3, 101), 0)
  assert.equal(listKeyTarget(50, 'End', 3, 101), 100)
  assert.equal(listKeyTarget(5, 'Enter', 3, 12), null)
})

test('연도 목록: min·max 가 있으면 그 해까지, 없으면 2000년 ~ 올해+5년(저장된 값이 밖이면 그 해까지)', () => {
  const years = (min, max, value = '') => yearOptions(min, max, value, '2026-12-22')
  const ends = (list) => [list[0], list.at(-1)]
  assert.deepEqual(ends(years('2025-12-22', '2026-12-22')), [2025, 2026])
  assert.deepEqual(ends(years('', '')), [2000, 2031])
  assert.deepEqual(ends(years('', '', '1900-05-05')), [1900, 2031])
  assert.deepEqual(ends(years('', '', '2080-05-05')), [2000, 2080])
  assert.deepEqual(ends(years('2026-01-01', '')), [2026, 2031])
  assert.deepEqual(ends(years('', '2026-12-22')), [2000, 2026])
  assert.deepEqual(ends(years('2040-01-01', '')), [2040, 2040])
  assert.deepEqual(ends(years('', '1990-12-31')), [1990, 1990])
  // 준 범위는 저장된 값이 밖이어도 넓히지 않는다
  assert.deepEqual(ends(years('2000-01-01', '2100-12-31', '1999-01-01')), [2000, 2100])
})

test('선택 창 범위: 준 min·max 는 그대로, 없는 쪽만 기본 범위로 채운다', () => {
  assert.deepEqual(pickerRange('', '', '', '2026-12-22'), {
    min: '2000-01-01',
    max: '2031-12-31',
  })
  assert.deepEqual(pickerRange('2026-12-22', '2027-12-22', '', '2026-12-22'), {
    min: '2026-12-22',
    max: '2027-12-22',
  })
})

test('선택 창 자리: 아래, 모자라면 위, 좌우는 화면 안', () => {
  const size = { width: 320, height: 360 }
  const wide = { width: 1280, height: 900 }
  assert.deepEqual(popupPosition({ top: 100, bottom: 140, left: 200 }, size, wide), {
    top: 144,
    left: 200,
  })
  assert.deepEqual(popupPosition({ top: 800, bottom: 840, left: 200 }, size, wide), {
    top: 436,
    left: 200,
  })
  const narrow = { width: 360, height: 740 }
  assert.equal(popupPosition({ top: 100, bottom: 140, left: 200 }, size, narrow).left, 32)
  assert.equal(popupPosition({ top: 100, bottom: 140, left: -5 }, size, narrow).left, 8)
  // 위아래 모두 모자라면 화면 아래에 맞춘다
  assert.equal(
    popupPosition({ top: 200, bottom: 240, left: 8 }, size, { width: 360, height: 500 }).top,
    132,
  )
})

test('오늘은 브라우저 시간대 날짜다', () => {
  assert.equal(localToday(new Date(2026, 0, 5, 0, 30)), '2026-01-05')
})

test('화면에 브라우저 날짜 칸(type="date")이 남아 있지 않다', () => {
  const root = new URL('../src/', import.meta.url)
  const files = readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.vue'))
  const left = files.filter((f) =>
    /<(BaseInput|input)\b[^>]*\stype="date"/.test(
      readFileSync(new URL(f.replaceAll('\\', '/'), root), 'utf8'),
    ),
  )
  assert.deepEqual(left, [])
})
