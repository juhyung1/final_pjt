import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizePostingHelper, splitRequirements } from '../src/api/postingHelper.ts'

const req = (id, requirementType) => ({ id, requirementType, name: `r${id}` })

test('요구 역량은 필수·우대·구분 없음으로 나뉘고 받은 순서를 지킨다', () => {
  const groups = splitRequirements([
    req(1, 'PREFERRED'),
    req(2, 'REQUIRED'),
    req(3, 'UNSPECIFIED'),
    req(4, 'REQUIRED'),
    req(5, 'SOMETHING_NEW'),
  ])
  assert.deepEqual(
    groups.required.map((r) => r.id),
    [2, 4],
  )
  assert.deepEqual(
    groups.preferred.map((r) => r.id),
    [1],
  )
  assert.deepEqual(
    groups.unspecified.map((r) => r.id),
    [3, 5],
  )
  assert.deepEqual(splitRequirements(), { required: [], preferred: [], unspecified: [] })
})

test('공고 도우미 결과: 서버 모양을 화면 모양으로 바꾼다', () => {
  const view = normalizePostingHelper({
    summary: '요약',
    hasExperience: true,
    gaps: [
      {
        competencyId: 3,
        competencyName: '메시지 처리',
        requirementType: 'REQUIRED',
        sentence: '문장',
      },
      { competencyId: 4, competencyName: 'UI', requirementType: 'PREFERRED', sentence: null },
    ],
    questions: [
      {
        question: '질문 1',
        requirements: [{ id: 5, name: 'Spring' }],
        experiences: [{ id: 12, name: '회원 API' }],
        answerHint: '힌트',
      },
      {
        question: '질문 2',
        requirements: [{ id: 6, name: 'Kafka' }],
        experiences: [],
        answerHint: '지어낸 힌트',
      },
    ],
  })
  assert.equal(view.summary, '요약')
  assert.equal(view.gaps[0].sentence, '문장')
  assert.equal(view.gaps[1].sentence, '')
  assert.deepEqual(view.questions[0].experiences, [{ id: 12, name: '회원 API' }])
  assert.equal(view.questions[0].answerHint, '힌트')
  // 근거 경험이 없으면 힌트를 보여 주지 않는다
  assert.equal(view.questions[1].answerHint, '')
})

test('공고 도우미 결과: 비었거나 깨진 값도 터지지 않는다', () => {
  const empty = normalizePostingHelper(null)
  assert.deepEqual(empty, { summary: '', hasExperience: true, gaps: [], questions: [] })
  const odd = normalizePostingHelper({
    questions: [
      { question: '' },
      { question: 'ok', requirements: [null, { id: 1 }], experiences: 'x' },
    ],
    gaps: 'x',
    hasExperience: false,
  })
  assert.equal(odd.hasExperience, false)
  assert.equal(odd.questions.length, 1)
  assert.deepEqual(odd.questions[0].requirements, [{ id: 1, name: '' }])
  assert.deepEqual(odd.questions[0].experiences, [])
})
