import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyFirstQuote,
  countChars,
  isOverLimit,
  pushVersion,
  splitHighlights,
} from '../src/features/posting/coverReviewFlow.ts'
import { diffText } from '../src/utils/textDiff.ts'

const s = (quote, text = '고침') => ({ quote, text })

test('diffText: 바뀐 단어만 표시하고 앞뒤는 그대로 둔다', () => {
  const d = diffText('나는 서버를 만들었다', '나는 API 서버를 설계했다')
  assert.equal(d.before.map((x) => x.text).join(''), '나는 서버를 만들었다')
  assert.equal(d.after.map((x) => x.text).join(''), '나는 API 서버를 설계했다')
  assert.deepEqual(
    d.before.filter((x) => x.changed).map((x) => x.text),
    ['만들었다'],
  )
  assert.ok(d.after.filter((x) => x.changed).some((x) => x.text.includes('API')))
})

test('diffText: 같은 글·빈 글·통째로 다른 글', () => {
  const same = diffText('같은 글', '같은 글')
  assert.deepEqual(same.before, [{ text: '같은 글', changed: false }])
  assert.deepEqual(same.after, [{ text: '같은 글', changed: false }])
  const empty = diffText('', '새 글')
  assert.deepEqual(empty.before, [])
  assert.deepEqual(empty.after, [{ text: '새 글', changed: true }])
  const all = diffText('가 나', '다 라')
  assert.ok(all.before.every((x) => x.changed || /^\s+$/.test(x.text)))
  assert.deepEqual(diffText('', ''), { before: [], after: [] })
})

test('diffText: 조각을 이어 붙이면 원래 글이 된다(줄바꿈 포함)', () => {
  const a = '첫 줄\n둘째 줄 입니다  끝'
  const b = '첫 줄\n둘째 문장 입니다 끝!'
  const d = diffText(a, b)
  assert.equal(d.before.map((x) => x.text).join(''), a)
  assert.equal(d.after.map((x) => x.text).join(''), b)
})

test('applyFirstQuote: 처음 나오는 한 곳만 바꾼다', () => {
  const r = applyFirstQuote('가나 다라 가나', '가나', 'X')
  assert.deepEqual(r, { ok: true, text: 'X 다라 가나' })
})

test('applyFirstQuote: 인용이 없거나 비면 실패한다', () => {
  assert.deepEqual(applyFirstQuote('본문', '없는 문장', 'X'), { ok: false, reason: 'not-found' })
  assert.deepEqual(applyFirstQuote('본문', '', 'X'), { ok: false, reason: 'empty' })
  assert.deepEqual(applyFirstQuote('본문', '본문', ''), { ok: false, reason: 'empty' })
})

test('applyFirstQuote: 3000자를 넘기면 실패한다', () => {
  const r = applyFirstQuote('가'.repeat(2999) + '나', '나', '다'.repeat(5))
  assert.deepEqual(r, { ok: false, reason: 'too-long' })
})

test('splitHighlights: 인용을 순서대로 조각으로 나눈다', () => {
  const { parts, states } = splitHighlights('앞 AAA 중간 BBB 끝', [s('BBB'), s('AAA')], [], [])
  assert.deepEqual(
    parts.map((p) => [p.text, p.index]),
    [
      ['앞 ', null],
      ['AAA', 1],
      [' 중간 ', null],
      ['BBB', 0],
      [' 끝', null],
    ],
  )
  assert.deepEqual(states, ['highlighted', 'highlighted'])
})

test('splitHighlights: 없는 인용은 missing, 겹치면 overlap, 처리한 건 칠하지 않는다', () => {
  const r = splitHighlights('abcdef', [s('bcd'), s('cde'), s('zzz'), s('ab'), s('f')], [], [3])
  assert.deepEqual(r.states, ['highlighted', 'overlap', 'missing', 'dismissed', 'highlighted'])
  assert.deepEqual(
    r.parts.filter((p) => p.index !== null).map((p) => p.index),
    [0, 4],
  )
  const done = splitHighlights('abc', [s('a')], [0], [])
  assert.deepEqual(done.states, ['applied'])
  assert.deepEqual(done.parts, [{ text: 'abc', index: null }])
})

test('splitHighlights: 같은 인용이 여러 번이면 첫 번째만 칠한다', () => {
  const { parts } = splitHighlights('가 가', [s('가')], [], [])
  assert.deepEqual(parts, [
    { text: '가', index: 0 },
    { text: ' 가', index: null },
  ])
  assert.deepEqual(splitHighlights('', [s('가')], [], []).parts, [])
})

test('countChars: 공백 포함·제외, 줄바꿈, 이모지', () => {
  assert.deepEqual(countChars('가 나\n다'), { withSpaces: 5, withoutSpaces: 3 })
  assert.deepEqual(countChars(''), { withSpaces: 0, withoutSpaces: 0 })
  assert.deepEqual(countChars('👍 a'), { withSpaces: 3, withoutSpaces: 2 })
})

test('isOverLimit: 공백 포함 글자 수가 제한을 넘을 때만 true', () => {
  assert.equal(isOverLimit('가나다', 3), false)
  assert.equal(isOverLimit('가나다라', 3), true)
  assert.equal(isOverLimit('가나다라', 0), false)
})

test('pushVersion: 같은 글이면 새 버전을 만들지 않고 번호는 이어진다', () => {
  const v1 = pushVersion([], '처음 글', 'a')
  assert.deepEqual(v1, [{ id: 1, label: '처음 글', text: 'a' }])
  assert.equal(pushVersion(v1, '확정 1', 'a').length, 1)
  const v2 = pushVersion(v1, '확정 1', 'b')
  assert.deepEqual(v2.map((v) => v.id), [1, 2])
})
