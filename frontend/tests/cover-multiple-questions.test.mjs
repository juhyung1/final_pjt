import assert from 'node:assert/strict'
import test from 'node:test'
import { coverResultQuestions } from '../src/features/posting/aiJobEntry.ts'
import { mayReplaceQuestions } from '../src/features/posting/coverQuestionSafety.ts'
import {
  normalizeCoverDraft,
  normalizeCoverReview,
  questionsFromDraft,
  toRequestQuestions,
  validateQuestions,
} from '../src/api/coverLetter.ts'

test('세 문항을 각각 보존해 초안 및 첨삭 요청을 만든다', () => {
  const input = [1, 2, 3].map((n) => ({ question: `문항 ${n}`, limit: 1000, text: `글 ${n}` }))
  assert.equal(validateQuestions(input, true), '')
  assert.deepEqual(toRequestQuestions(input, true), input)
  assert.deepEqual(
    toRequestQuestions(input, false),
    input.map(({ question, limit }) => ({ question, limit })),
  )
  assert.match(validateQuestions([...input, input[0]], true), /최대/)
})

test('여러 초안과 첨삭 결과가 문항별 순서를 유지한다', () => {
  const answers = [1, 2, 3].map((n) => ({
    question: `문항 ${n}`,
    limit: 1000,
    paragraphs: [{ text: `초안 ${n}` }],
  }))
  assert.deepEqual(
    questionsFromDraft(normalizeCoverDraft({ answers })).map((q) => q.text),
    ['초안 1', '초안 2', '초안 3'],
  )
  const review = normalizeCoverReview({
    answers: answers.map((a, i) => ({ question: a.question, suggestions: [`제안 ${i + 1}`] })),
  })
  assert.deepEqual(
    review.answers.map((a) => a.suggestions[0]),
    ['제안 1', '제안 2', '제안 3'].map((text) => ({ quote: '', text })),
  )
  assert.deepEqual(
    coverResultQuestions({ answers }, 1000).map((q) => q.question),
    ['문항 1', '문항 2', '문항 3'],
  )
})

test('알림 결과의 잘못된 제한은 기본값으로 대체한다', () => {
  assert.deepEqual(coverResultQuestions({ answers: [{ question: '문항', limit: 99999 }] }, 1000), [
    { question: '문항', limit: 1000, text: '' },
  ])
})

test('초안 대기 중 다른 문항을 수정했다면 모든 입력을 보존한다', () => {
  const input = [
    { question: '첫 문항', limit: 1000, text: '첫 글' },
    { question: '둘째 문항', limit: 1000, text: '둘째 글' },
  ]
  const snapshot = JSON.stringify(input)
  assert.equal(mayReplaceQuestions(snapshot, input), true)
  input[1].text = '기다리는 동안 수정한 둘째 글'
  assert.equal(mayReplaceQuestions(snapshot, input), false)
  assert.equal(mayReplaceQuestions(null, input), false)
  assert.equal(mayReplaceQuestions(null, [{ question: '', limit: 1000, text: '' }]), true)
})
