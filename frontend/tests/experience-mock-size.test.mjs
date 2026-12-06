import assert from 'node:assert/strict'
import test from 'node:test'
import { parsePageSize } from '../src/api/mock/pageParams.js'

// 경험 목록 mock 이 백엔드(ExperienceService)처럼 size 1~50 만 받는지 본다.
// 진행 기록(WF28)이 size=100 을 보내 실제 백엔드에서 400 INVALID_PAGE 가 났던 이관 버그의 재발 방지다.
test('1~50 은 받고 51 이상·0·음수·숫자 아님은 null(=400 INVALID_PAGE)', () => {
  assert.equal(parsePageSize(50), 50)
  assert.equal(parsePageSize('1'), 1)
  for (const raw of [51, 100, 0, -1, 'abc', 2.5])
    assert.equal(parsePageSize(raw), null, String(raw))
})

test('size 를 안 보내면 기본 20', () => {
  assert.equal(parsePageSize(undefined), 20)
  assert.equal(parsePageSize(''), 20)
})
