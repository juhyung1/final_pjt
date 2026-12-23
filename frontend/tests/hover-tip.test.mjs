import assert from 'node:assert/strict'
import test from 'node:test'
import { dayTip } from '../src/features/progress/grass.ts'
import { tipPosition } from '../src/utils/tipPosition.ts'

test('잔디 말풍선: 날짜·건수 아래에 제목 3개까지, 나머지는 외 N건', () => {
  assert.equal(dayTip('12월 4일', 0), '12월 4일\n기록 없음')
  assert.equal(dayTip('12월 4일', 2, ['가', '나']), '12월 4일 · 2건\n가\n나')
  assert.equal(
    dayTip('12월 4일', 5, ['가', '나', '다', '라', '마']),
    '12월 4일 · 5건\n가\n나\n다\n외 2건',
  )
  assert.equal(dayTip('12월 4일', 1), '12월 4일 · 1건')
})

test('말풍선 자리: 위 가운데, 위가 모자라면 아래, 옆으로 넘치면 안쪽', () => {
  const tip = { width: 100, height: 40 }
  const at = (top, left) => ({ top, bottom: top + 20, left, width: 20 })
  assert.deepEqual(tipPosition(at(200, 200), tip, 1000), { top: 152, left: 160 })
  assert.deepEqual(tipPosition(at(30, 200), tip, 1000), { top: 58, left: 160 })
  assert.equal(tipPosition(at(200, 0), tip, 1000).left, 8)
  assert.equal(tipPosition(at(200, 980), tip, 1000).left, 892)
})
