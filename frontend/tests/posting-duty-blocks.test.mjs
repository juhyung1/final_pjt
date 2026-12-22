import assert from 'node:assert/strict'
import test from 'node:test'
import { parseDutyBody } from '../src/features/posting/dutyBlocks.ts'

// 상세 요강 원문 나누기(WT-07). 예시는 직접 지어낸 짧은 글이다.
const segments = (blocks) => blocks.flatMap((b) => (b.type === 'list' ? b.items : [b]))
/** 원문 글자를 바꾸거나 순서를 바꾸지 않았는지: 모든 조각이 원문의 해당 위치와 같고, 빠진 것은 목록 기호와 공백뿐 */
function assertKeepsText(body, blocks) {
  let prev = 0
  let rest = ''
  for (const s of segments(blocks)) {
    assert.ok(s.start >= prev, `순서: ${s.text}`)
    assert.equal(body.slice(s.start, s.start + s.text.length), s.text)
    rest += body.slice(prev, s.start)
    prev = s.start + s.text.length
  }
  rest += body.slice(prev)
  assert.equal(rest.replace(/[\s\u200b\ufeff\-*–ㆍ•·‣◦∙・]/g, ''), '')
}
const shape = (body) => {
  const blocks = parseDutyBody(body)
  assertKeepsText(body, blocks)
  return blocks.map((b) =>
    b.type === 'list' ? ['list', b.items.map((i) => i.text)] : [b.type, b.text],
  )
}

test('소제목·목록·문단으로 나누고 빈 줄로 떨어진 목록 항목은 한 목록으로 잇는다', () => {
  const body = '주요업무\n\n- 화면 만들기\n\n- API 붙이기\nㆍ로그 보기\n• 배포\n·점검\n\n가짜 회사는 이렇게 일해요.'
  assert.deepEqual(shape(body), [
    ['heading', '주요업무'],
    ['list', ['화면 만들기', 'API 붙이기', '로그 보기', '배포', '점검']],
    ['paragraph', '가짜 회사는 이렇게 일해요.'],
  ])
})

test('기호·괄호·그림 문자가 붙은 소제목은 원문 글자를 그대로 둔다', () => {
  for (const line of [
    '▮ 담당 업무',
    '■ 우대사항',
    '| 이런 분이면 더 좋아요.',
    '⎥\ufeff조직 소개',
    '[데이터 도구]',
    '【근무 조건】',
    '🎯 이런 분과 함께해요',
    '📋 맡게 될 일',
    'What You’ll Do',
    'Required Skills:',
    '자격 요건',
  ]) {
    assert.deepEqual(shape(line), [['heading', line]], line)
  }
})

test('애매한 줄은 문단으로 둔다', () => {
  for (const line of [
    '🍀 가짜회사는',
    '🚀 우리는 오늘도 배포해요.',
    '높은 책임감을 갖춘 분',
    '기술스택은 팀에서 함께 정해요',
    '-10도 창고에서 일해요',
    '2026년 채용',
    '[필수] 자바를 써 본 분',
    `■ ${'긴 제목'.repeat(10)}`,
    '-',
  ]) {
    assert.deepEqual(shape(line), [['paragraph', line]], line)
  }
})

test('빈 줄 없이 이어지는 문단 줄은 줄바꿈째 한 문단, 빈 줄은 문단을 나눈다', () => {
  const body = '  첫째 줄\n둘째 줄\n\n셋째 줄\r\n'
  assert.deepEqual(shape(body), [
    ['paragraph', '첫째 줄\n둘째 줄'],
    ['paragraph', '셋째 줄'],
  ])
})

test('빈 글·공백뿐인 글은 아무것도 만들지 않는다', () => {
  assert.deepEqual(parseDutyBody(''), [])
  assert.deepEqual(parseDutyBody(' \n\n\ufeff\n'), [])
})
