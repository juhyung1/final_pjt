import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyFirstQuote,
  countChars,
  followUps,
  isOverLimit,
  missingInText,
  pushVersion,
  reviewItems,
  splitMarks,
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

const mark = (id, tone, quote) => ({ id, tone, quote })
const shape = (segments) => segments.map((x) => [x.text, x.marks.map((m) => m.id).join()])

test('splitMarks: 인용을 처음 나오는 한 곳씩 칠하고, 이어 붙이면 원래 글이 된다', () => {
  const text = '앞 AAA 중간 BBB 끝 AAA'
  const segments = splitMarks(text, [mark('s1', 'suggestion', 'BBB'), mark('c0', 'claim', 'AAA')])
  assert.deepEqual(shape(segments), [
    ['앞 ', ''],
    ['AAA', 'c0'],
    [' 중간 ', ''],
    ['BBB', 's1'],
    [' 끝 AAA', ''],
  ])
  assert.equal(segments.map((x) => x.text).join(''), text)
  assert.deepEqual(splitMarks('', []), [])
  assert.deepEqual(shape(splitMarks('글', [mark('s0', 'suggestion', '없음')])), [['글', '']])
})

test('splitMarks: 겹친 곳은 두 표시를 모두 갖고 고칠 제안 색이 앞에 온다', () => {
  const marks = [mark('c0', 'claim', 'abcdef'), mark('s0', 'suggestion', 'cd')]
  assert.deepEqual(shape(splitMarks('abcdef', marks)), [
    ['ab', 'c0'],
    ['cd', 's0,c0'],
    ['ef', 'c0'],
  ])
})

test('reviewItems: 글에 나온 순서로 세우고 찾을 수 없는 것은 뒤로 보낸다', () => {
  const claim = (quote) => ({ quote, reason: '근거 없음', experiences: [] })
  const items = reviewItems('가 나 다', [s('다'), s(''), s('나')], [claim('가')])
  assert.deepEqual(
    items.map((i) => i.id),
    ['c0', 's2', 's0', 's1'],
  )
})

test('missingInText: 필수를 먼저, 지금 글에 있는 이름과 종류 없는 요구는 빼고 5개까지', () => {
  const m = (name, requirementType) => ({ name, requirementType })
  const list = [
    m('Kafka', 'PREFERRED'),
    m('Redis', 'REQUIRED'),
    m('Java', 'REQUIRED'),
    m('X', 'UNSPECIFIED'),
  ]
  assert.deepEqual(
    missingInText(list, 'java 로 만들었다').map((x) => x.name),
    ['Redis', 'Kafka'],
  )
  assert.equal(
    missingInText(
      Array.from({ length: 9 }, (_, i) => m(`n${i}`, 'REQUIRED')),
      '',
    ).length,
    5,
  )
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
  assert.deepEqual(v1, [{ id: 1, label: '처음 글', text: 'a', applied: [] }])
  assert.equal(pushVersion(v1, '확정 1', 'a').length, 1)
  const v2 = pushVersion(v1, '확정 1', 'b')
  assert.deepEqual(
    v2.map((v) => v.id),
    [1, 2],
  )
})

import { ref, nextTick } from 'vue'
import { useCoverReviewFlow } from '../src/features/posting/composables/useCoverReviewFlow.ts'

function setup() {
  const texts = ref(['서버를 만들었다', '둘째 문항 글'])
  const selected = ref(0)
  const reviewNo = ref([1, 1]) // 문항마다 첨삭을 받은 횟수
  const key = {
    get value() {
      return `${selected.value}-${reviewNo.value[selected.value]}`
    },
  }
  const suggestionsOf = [
    [{ quote: '만들었다', text: '설계했다' }],
    [{ quote: '둘째', text: '두 번째' }],
  ]
  const text = {
    get value() {
      return texts.value[selected.value]
    },
  }
  const setText = (v) => {
    texts.value[selected.value] = v
  }
  const suggestions = {
    get value() {
      return suggestionsOf[selected.value]
    },
  }
  const flow = useCoverReviewFlow({ text, setText, suggestions, claims: { value: [] }, key })
  return { texts, selected, reviewNo, flow }
}

test('첨삭 흐름: 문항을 오가도 문항별 처음 글·반영 기록이 유지된다', () => {
  const { texts, selected, flow } = setup()
  flow.ensure()
  flow.open('s0')
  flow.apply()
  assert.equal(texts.value[0], '서버를 설계했다')
  selected.value = 1
  flow.ensure()
  assert.equal(flow.original.value, '둘째 문항 글')
  assert.deepEqual(
    flow.versions.value.map((v) => v.label),
    ['처음 글'],
  )
  selected.value = 0
  flow.ensure()
  assert.equal(flow.original.value, '서버를 만들었다')
  assert.equal(flow.isChanged.value, true)
  assert.equal(flow.counts.value.done, 1)
  assert.deepEqual(
    flow.segments.value.at(-1).marks.map((m) => m.tone),
    ['applied'],
  )
  flow.revertAll()
  assert.equal(texts.value[0], '서버를 만들었다')
})

test('첨삭 흐름: 새 첨삭 결과가 오면 그 문항 기록만 새로 시작한다', async () => {
  const { texts, selected, reviewNo, flow } = setup()
  selected.value = 1
  flow.ensure()
  flow.show('compare')
  selected.value = 0
  flow.ensure()
  flow.open('s0')
  flow.apply()
  reviewNo.value[0] = 2
  await nextTick()
  flow.ensure()
  assert.equal(flow.original.value, texts.value[0])
  assert.equal(flow.isChanged.value, false)
  selected.value = 1
  assert.equal(flow.view.value, 'compare')
})

test('첨삭 흐름: 이전 버전을 되돌리면 그 버전에 반영된 제안도 함께 복원된다(중복 적용 방지)', () => {
  const texts = ref(['서버를 만들었다 그리고 배포했다'])
  const sugg = [
    { quote: '서버', text: '안정적인 서버' },
    { quote: '배포했다', text: '무중단 배포했다' },
  ]
  const text = {
    get value() {
      return texts.value[0]
    },
  }
  const setText = (v) => {
    texts.value[0] = v
  }
  const flow = useCoverReviewFlow({
    text,
    setText,
    suggestions: { value: sugg },
    claims: { value: [] },
    key: { value: '0-1' },
  })
  flow.ensure()
  flow.open('s0')
  flow.apply()
  flow.show('compare') // 비교를 열면 지금 글(제안 0 적용)이 버전으로 남는다
  flow.show('review')
  flow.open('s1')
  flow.apply()
  const confirmed = flow.versions.value.find((v) => v.label.startsWith('고친 글'))
  flow.restore(confirmed.id)
  assert.equal(texts.value[0], '안정적인 서버를 만들었다 그리고 배포했다')
  // 0 은 이미 반영됨(다시 칠하지 않음), 1 은 다시 칠함
  assert.equal(flow.current.value.id, 's1')
  assert.equal(flow.counts.value.done, 1)
  // 처음 글로 되돌리면 반영 기록도 비워진다
  flow.restore(flow.versions.value[0].id)
  assert.equal(flow.counts.value.left, 2)
})

test('다시 쓴 글로 바꾸면 비교를 보여 주고, 바꾸기 전 글과 처음 글로 돌아갈 수 있다', () => {
  const { texts, flow } = setup()
  flow.ensure()
  const first = texts.value[0]
  texts.value[0] = '조금 고친 글'
  flow.replaceAll('다시 쓴 글', '답변을 넣은 글')
  assert.equal(texts.value[0], '답변을 넣은 글')
  assert.equal(flow.view.value, 'compare')
  assert.deepEqual(
    flow.versions.value.map((v) => v.text),
    [first, '조금 고친 글', '답변을 넣은 글'],
  )
  flow.restore(2)
  assert.equal(texts.value[0], '조금 고친 글')
  flow.revertAll()
  assert.equal(texts.value[0], first)
})

test('보완 답변: 질문이 있는 항목에 적은 답만 앞뒤 공백을 떼고 보낸다', () => {
  const checks = [
    { key: 'ANSWER', question: '' },
    { key: 'RESULT', question: '어떻게 확인했나요?' },
    { key: 'ACTION', question: '무엇을 했나요?' },
  ]
  assert.deepEqual(followUps(checks, { ANSWER: '답', RESULT: ' 쟀어요 ', ACTION: '  ' }), [
    { key: 'RESULT', question: '어떻게 확인했나요?', answer: '쟀어요' },
  ])
})

test('최종본 저장: 기다리는 동안 문항을 옮기거나 글을 고쳐도 보낸 글만 최종본이 된다', () => {
  const { texts, selected, flow } = setup()
  flow.ensure()
  texts.value[0] = '다듬은 글'
  const sent = texts.value[0]
  const markFinal = flow.prepareFinal()
  texts.value[0] = '저장하는 동안 더 고친 글'
  selected.value = 1
  flow.ensure()
  markFinal()
  assert.ok(!flow.versions.value.some((v) => v.label.startsWith('최종본')))
  selected.value = 0
  assert.match(flow.versions.value.at(-1).label, /^최종본/)
  assert.equal(flow.versions.value.at(-1).text, sent)
})

test('첨삭 카드: 제안과 근거 부족을 하나씩 처리하고 다음 것을 연다. 적용할 수 없으면 이유를 남긴다', () => {
  const texts = ref('서버를 만들었다. 배포했다.')
  const flow = useCoverReviewFlow({
    text: texts,
    setText: (v) => (texts.value = v),
    suggestions: { value: [{ quote: '배포했다', text: '무중단 배포했다' }] },
    claims: { value: [{ quote: '서버를 만들었다', reason: '근거 없음', experiences: [] }] },
    key: { value: '1-1' },
  })
  flow.ensure()
  assert.equal(flow.current.value.id, 'c0')
  flow.move(-1) // 처음에서 이전을 누르면 끝으로 돈다
  assert.equal(flow.current.value.id, 's0')
  texts.value = '서버를 만들었다. 운영했다.'
  assert.equal(flow.isPlaced.value, false)
  flow.apply()
  assert.match(flow.message.value, /본문이 바뀌어서/)
  assert.equal(flow.counts.value.left, 2)
  texts.value = '서버를 만들었다. 배포했다.'
  flow.apply()
  assert.equal(flow.current.value.id, 'c0')
  flow.dismiss()
  assert.equal(flow.current.value, null)
  assert.deepEqual(flow.counts.value, { total: 2, left: 0, done: 2, suggestion: 0, claim: 0 })
})

test('버전 기록: 되돌린 뒤에도 고친 글로 돌아올 수 있고, 같은 글을 최종본으로 저장하면 한 줄로 남는다', () => {
  const { texts, flow } = setup()
  flow.ensure()
  flow.apply()
  flow.show('compare')
  flow.revertAll()
  assert.equal(texts.value[0], '서버를 만들었다')
  flow.show('compare')
  const labels = () => flow.versions.value.map((v) => v.label)
  assert.deepEqual(labels(), ['처음 글', '고친 글 1'])
  flow.restore(2)
  assert.equal(texts.value[0], '서버를 설계했다')
  flow.prepareFinal()()
  assert.deepEqual(labels(), ['처음 글', '최종본'])
})
