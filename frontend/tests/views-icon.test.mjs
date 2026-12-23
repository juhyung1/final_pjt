import assert from 'node:assert/strict'
import test from 'node:test'
import { ICONS } from '../src/utils/icons.ts'

// 글 목록은 아이콘을 모두 16px 로 그린다. 격자 크기가 달라 strokeWidth 가 아니라 그려진 굵기로 견준다.
const drawn = (name) => (ICONS[name].strokeWidth * 16) / ICONS[name].size

test('조회수 아이콘은 댓글·좋아요 사이 굵기로 그려지고, 비밀번호 보기 아이콘은 그대로다', () => {
  assert.ok(drawn('views') <= drawn('comment'))
  assert.ok(drawn('views') >= drawn('heart'))
  assert.equal(ICONS.eye.strokeWidth, 2.25)
  assert.deepEqual(ICONS.views.shapes, ICONS.eye.shapes)
})
