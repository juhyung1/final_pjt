import assert from 'node:assert/strict'
import test from 'node:test'
import { tabIndicatorStyle } from '../src/utils/tabIndicator.ts'

test('tabIndicatorStyle: 눌린 탭이 없으면 막대를 숨긴다', () => {
  assert.deepEqual(tabIndicatorStyle(null), { display: 'none' })
})

test('tabIndicatorStyle: 위치는 translate, 크기는 width·height 로 준다', () => {
  assert.deepEqual(tabIndicatorStyle({ x: 40, y: 2, width: 96, height: 36 }), {
    width: '96px',
    height: '36px',
    transform: 'translate(40px, 2px)',
  })
})
