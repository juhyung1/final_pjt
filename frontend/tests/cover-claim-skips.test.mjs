import assert from 'node:assert/strict'
import test from 'node:test'
import { NO_SKIPS, skipClaim, skippedIndexes } from '../src/features/posting/coverClaimSkips.ts'

const claim = (quote) => ({ quote, reason: '근거 없음', experiences: [] })

test('처음에는 넘긴 카드가 없다', () => {
  assert.deepEqual(skippedIndexes(NO_SKIPS, [claim('a')]), [])
})

test('넘긴 카드 번호를 모으고, 같은 번호를 또 눌러도 한 번만 담는다', () => {
  const claims = [claim('a'), claim('b')]
  let state = skipClaim(NO_SKIPS, claims, 0)
  state = skipClaim(state, claims, 1)
  state = skipClaim(state, claims, 1)
  assert.deepEqual(skippedIndexes(state, claims), [0, 1])
})

test('첨삭을 다시 받아 결과가 바뀌면 이전에 넘긴 번호는 새 결과에 적용되지 않는다', () => {
  const first = [claim('a'), claim('b')]
  const state = skipClaim(skipClaim(NO_SKIPS, first, 0), first, 1)
  const second = [claim('c'), claim('d')]
  assert.deepEqual(skippedIndexes(state, second), [])
  assert.deepEqual(skippedIndexes(state, first), [0, 1])
})

test('새 결과에서 넘기면 새 결과 기준으로만 기억한다', () => {
  const first = [claim('a')]
  const second = [claim('c'), claim('d')]
  const state = skipClaim(skipClaim(NO_SKIPS, first, 0), second, 1)
  assert.deepEqual(skippedIndexes(state, second), [1])
})

test('제안(문자열 목록)도 같은 방식으로 무시하고, 다시 받은 결과에는 적용되지 않는다', () => {
  const first = ['더 구체적으로 쓰세요', '역할을 밝히세요']
  const state = skipClaim(skipClaim(NO_SKIPS, first, 1), first, 1)
  assert.deepEqual(skippedIndexes(state, first), [1])
  assert.deepEqual(skippedIndexes(state, ['더 구체적으로 쓰세요', '역할을 밝히세요']), [])
  assert.deepEqual(skippedIndexes(NO_SKIPS, []), [])
})
