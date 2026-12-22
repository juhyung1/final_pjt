import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  HOVER_DELAY_MS,
  RETURN_DELAY_MS,
  hoverDelay,
  isInside,
  openAfterClick,
} from '../src/utils/hoverAccordion.ts'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

// 분류 목록 y 0~220, 분류 버튼 높이 44
const list = { top: 0, right: 320, bottom: 220, left: 0 }
const button = { top: 88, right: 320, bottom: 132, left: 0 }
const move = (over) => ({
  previous: { x: 10, y: 70 },
  point: { x: 10, y: 90 },
  button,
  list,
  openIndex: null,
  index: 2,
  ...over,
})

test('포인터가 버튼 밖에서 들어오면 잠깐 머문 뒤 연다', () => {
  assert.equal(hoverDelay(move({})), HOVER_DELAY_MS)
  assert.equal(hoverDelay(move({ previous: null })), HOVER_DELAY_MS)
})

test('이미 열린 분류는 다시 열지 않는다', () => {
  assert.equal(hoverDelay(move({ openIndex: 2 })), null)
})

test('좌표가 그대로인 이벤트는 움직인 것으로 보지 않는다', () => {
  assert.equal(hoverDelay(move({ previous: { x: 10, y: 90 } })), null)
})

test('가만히 있던 포인터 밑으로 밀려온 분류는 살짝 흔들려도 열지 않는다', () => {
  assert.equal(hoverDelay(move({ previous: { x: 10, y: 100 }, point: { x: 11, y: 101 } })), null)
})

test('펼친 분류보다 아래 분류에 아래에서 올라오며 들어오면(세부 메뉴로 돌아가는 길) 더 오래 머물러야 연다', () => {
  const up = { previous: { x: 10, y: 150 }, point: { x: 10, y: 120 } }
  assert.ok(RETURN_DELAY_MS > HOVER_DELAY_MS)
  assert.equal(hoverDelay(move({ ...up, openIndex: 1 })), RETURN_DELAY_MS)
  // 펼친 것이 없거나 위 분류를 향해 올라가는 것은 평소대로다
  assert.equal(hoverDelay(move(up)), HOVER_DELAY_MS)
  assert.equal(hoverDelay(move({ ...up, openIndex: 3 })), HOVER_DELAY_MS)
  // 목록 바깥(계정 구역)에서 올라온 것은 새로 들어온 것이다
  assert.equal(
    hoverDelay(move({ previous: { x: 10, y: 260 }, point: { x: 10, y: 120 }, openIndex: 1 })),
    HOVER_DELAY_MS,
  )
})

test('버튼 범위는 위·왼쪽 끝을 넣고 아래·오른쪽 끝은 뺀다', () => {
  assert.equal(isInside({ x: 0, y: 88 }, button), true)
  assert.equal(isInside({ x: 0, y: 132 }, button), false)
})

test('누르면 펼치고, 다시 누르면 접는다', () => {
  assert.equal(openAfterClick({ openIndex: null, index: 1, hoverOpened: null }), 1)
  assert.equal(openAfterClick({ openIndex: 0, index: 1, hoverOpened: null }), 1)
  assert.equal(openAfterClick({ openIndex: 1, index: 1, hoverOpened: null }), null)
})

test('hover 로 방금 연 분류는 첫 누름에 닫히지 않는다', () => {
  assert.equal(openAfterClick({ openIndex: 1, index: 1, hoverOpened: 1 }), 1)
})

test('모바일 전체 메뉴의 분류는 상태를 알리는 버튼이고, 접힌 세부 메뉴는 숨긴다', () => {
  const source = read('../src/components/layout/AppMobileMenu.vue')
  assert.match(source, /:aria-expanded="openIndex === i"/)
  assert.match(source, /:aria-controls="`gnb-sub-\$\{i\}`"/)
  assert.match(source, /:id="`gnb-sub-\$\{i\}`"/)
  assert.match(source, /'invisible grid-rows-\[0fr\]'/)
  assert.match(source, /:inert="openIndex !== i"/)
  // 터치 뒤의 가짜 mouseenter 를 받지 않게 pointer 이벤트만 쓴다
  assert.doesNotMatch(source, /@mouse(enter|over|move)=/)
  // 둘러보기가 메뉴를 잡고 있는 동안에는 펼치지 않는다
  assert.match(source, /useHoverAccordion\(list, \(\) => tourMenu\.held\)/)
})
