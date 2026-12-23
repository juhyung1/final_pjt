import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import { aiErrorMessage } from '../src/utils/aiErrorMessage.ts'
import {
  charCount,
  applyCoverSuggestion,
  coverErrorMessage,
  draftAnswerText,
  FEATURES,
  normalizeCoverDraft,
  normalizeCoverReview,
  normalizeCoverRewrite,
  recoverReviewText,
  questionsFromDraft,
  requestKey,
  toRequestQuestions,
  ungroundedNote,
  usedRequirements,
  validateExperienceChoice,
  validateQuestions,
} from '../src/api/coverLetter.ts'
import { coverLetterRoutes } from '../src/router/coverLetterRoutes.ts'

const q = (question = '지원 동기', limit = 500, text = '') => ({ question, limit, text })

test('글자 수는 공백을 포함해 코드 포인트로 센다', () => {
  assert.equal(charCount('가나 다'), 4)
  assert.equal(charCount('😀a'), 2)
  assert.equal(charCount(null), 0)
})

test('초안 요청은 text 를 보내지 않고 빈 문항을 뺀다', () => {
  const list = toRequestQuestions([q('  동기  ', 300, '글'), q('', 500, '')], false)
  assert.deepEqual(list, [{ question: '동기', limit: 300 }])
  const review = toRequestQuestions([q('동기', 300, ' 글 ')], true)
  assert.deepEqual(review, [{ question: '동기', limit: 300, text: '글' }])
})

test('사용할 경험을 모두 빼면 초안은 요청 전에 막고, 첨삭·경험 없는 회원은 막지 않는다', () => {
  assert.equal(validateExperienceChoice(3, 1, false), '')
  assert.match(validateExperienceChoice(3, 0, false), /하나 이상 남겨/)
  assert.equal(validateExperienceChoice(3, 0, true), '')
  assert.equal(validateExperienceChoice(0, 0, false), '')
})

test('문항 입력 검사: 개수·길이·글자 수 제한·첨삭할 글', () => {
  assert.equal(validateQuestions([q()], false), '')
  assert.match(validateQuestions([q('', 500)], false), /^문항을 입력해 주세요\.$/)
  assert.match(validateQuestions([q(), q(), q(), q()], false), /최대 3개/)
  assert.match(validateQuestions([q('가'.repeat(201))], false), /200자/)
  assert.match(validateQuestions([q('a', 99)], false), /100~2000/)
  assert.match(validateQuestions([q('a', 2001)], false), /100~2000/)
  assert.match(validateQuestions([q('a', 500.5)], false), /100~2000/)
  assert.match(validateQuestions([q('a', 500, '')], true), /글을 입력/)
  assert.match(validateQuestions([q('a', 500, '가'.repeat(3001))], true), /3000자/)
  assert.equal(validateQuestions([q('a', 500, '글')], true), '')
})

test('Idempotency-Key: 같은 입력이면 같고 입력·공고·기능이 다르면 다르며 다시 만들기는 새 키', () => {
  const a = [{ question: '동기', limit: 500 }]
  const key = requestKey(FEATURES.draft, 7, a)
  assert.equal(key, requestKey(FEATURES.draft, 7, [{ question: '동기', limit: 500 }]))
  assert.notEqual(key, requestKey(FEATURES.draft, 7, [{ question: '동기', limit: 501 }]))
  assert.notEqual(key, requestKey(FEATURES.draft, 8, a))
  assert.notEqual(key, requestKey(FEATURES.review, 7, a))
  assert.notEqual(key, requestKey(FEATURES.draft, 7, a, '123'))
  assert.ok(key.length <= 200 && key.startsWith('cover-draft-7-'))
})

test('초안 결과: 근거 없는 문단은 grounded=false, 글자 수 초과를 알린다', () => {
  const draft = normalizeCoverDraft({
    answers: [
      {
        no: 1,
        question: '동기',
        limit: 10,
        charCount: 14,
        paragraphs: [
          {
            text: '근거 있는 문단',
            experiences: [{ id: 3, name: '경험' }],
            requirements: [{ id: 5, name: 'Spring' }],
          },
          { text: '근거 없는 문단', experiences: [], requirements: [] },
          { text: '' },
        ],
      },
    ],
  })
  const a = draft.answers[0]
  assert.equal(a.paragraphs.length, 2)
  assert.deepEqual(
    a.paragraphs.map((p) => p.grounded),
    [true, false],
  )
  assert.equal(a.overBy, 4)
  assert.equal(draftAnswerText(a), '근거 있는 문단\n\n근거 없는 문단')
  assert.deepEqual(usedRequirements(draft), [{ id: 5, name: 'Spring' }])
  assert.deepEqual(normalizeCoverDraft(null), { answers: [] })
})

test('첨삭 결과: 빠진 요구·근거 없는 주장·제안', () => {
  const review = normalizeCoverReview({
    missing: [
      {
        requirementId: 5,
        name: 'Spring',
        requirementType: 'REQUIRED',
        hasExperience: true,
        sentence: '문장',
      },
    ],
    answers: [
      {
        no: 1,
        question: '동기',
        limit: 100,
        charCount: 90,
        claims: [
          { quote: '인용', reason: '이유', experiences: [{ id: 3, name: '경험' }] },
          { quote: '' },
        ],
        suggestions: ['제안', ''],
      },
    ],
  })
  assert.equal(review.missing[0].hasExperience, true)
  assert.equal(review.answers[0].claims.length, 1)
  assert.deepEqual(review.answers[0].suggestions, [{ quote: '', text: '제안' }])
  assert.equal(review.answers[0].overBy, 0)
  assert.deepEqual(normalizeCoverReview(undefined), { missing: [], answers: [] })
})

test('원문이 정확히 한 번 있을 때만 제안을 반영하고 이전 결과도 연다', () => {
  assert.equal(applyCoverSuggestion('하나. 둘.', '하나.', '수정.'), '수정. 둘.')
  assert.equal(applyCoverSuggestion('하나. 하나.', '하나.', '수정.'), null)
  assert.equal(applyCoverSuggestion('고친 글', '하나.', '수정.'), null)
  const review = normalizeCoverReview({
    answers: [{ suggestions: ['수정.'], suggestionEdits: [{ quote: '하나.', text: '수정.' }] }],
  })
  assert.deepEqual(review.answers[0].suggestions, [{ quote: '하나.', text: '수정.' }])
})

test('알림 첨삭 원문은 입력이 비고 문항이 일치할 때만 복원한다', () => {
  const review = normalizeCoverReview({ answers: [{ question: '지원 동기', text: '원문입니다.' }] })
  const answer = review.answers[0]
  assert.equal(recoverReviewText('', '지원 동기', answer.question, answer.text), '원문입니다.')
  assert.equal(recoverReviewText('수정 중', '지원 동기', answer.question, answer.text), '수정 중')
  assert.equal(recoverReviewText('', '다른 문항', answer.question, answer.text), '')
  assert.equal(recoverReviewText('', '', '', '원문'), '')
  assert.equal(normalizeCoverReview({ answers: [{}] }).answers[0].text, '')
})

test('오류 코드별 안내 문구', () => {
  assert.match(coverErrorMessage({ code: 'EVAL_POSTING_LOCKED' }), /평가용 공고/)
  assert.match(coverErrorMessage({ code: 'POSTING_REQUIREMENTS_EMPTY' }), /검수/)
  assert.match(coverErrorMessage({ code: 'COVER_EXPERIENCE_EMPTY' }), /경험/)
  assert.equal(coverErrorMessage({ code: 'X', message: '서버 문구' }), '서버 문구')
})

test('한도 초과(AI_RATE_LIMITED)는 AI 화면 공통 문구를 쓴다', () => {
  assert.equal(
    coverErrorMessage({ code: 'AI_RATE_LIMITED' }),
    aiErrorMessage('AI_RATE_LIMITED', 'COVER_DRAFT'),
  )
  assert.match(coverErrorMessage({ code: 'AI_RATE_LIMITED' }), /내일 다시/)
  assert.equal(
    coverErrorMessage({ code: 'AI_RATE_LIMITED', message: '남은 횟수 0' }),
    '남은 횟수 0',
  )
})

const stub = { render: () => null }
async function go(path) {
  const routes = coverLetterRoutes.map((r) => ({ ...r, component: stub }))
  routes.push({ path: '/postings/:id', name: 'PostingDetail', component: stub })
  routes.push({ path: '/:pathMatch(.*)*', name: 'NotFound', component: stub })
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  return router.currentRoute.value
}

test('S-35 경로: 로그인 필요, 숫자 id 만, 공고 상세와 겹치지 않는다', async () => {
  const ok = await go('/postings/12/cover-letter?tab=review')
  assert.equal(ok.name, 'CoverLetter')
  assert.equal(ok.params.id, '12')
  assert.equal(ok.meta.auth, true)
  assert.equal((await go('/postings/abc/cover-letter')).name, 'NotFound')
  assert.equal((await go('/postings/12')).name, 'PostingDetail')
})

test('초안을 첨삭으로 옮길 때 빈 문항을 뺀 답변의 문항·글자 수·글을 한 묶음으로 쓴다', () => {
  // 1번을 비우고 2번만 넣어 생성하면 답변은 2번 하나뿐이다. 입력 칸 순서로 넣으면 빈 1번에 들어간다.
  const draft = {
    answers: [
      {
        question: '협업 경험',
        limit: 500,
        paragraphs: [{ text: '첫 문단' }, { text: '둘째 문단' }],
      },
    ],
  }
  assert.deepEqual(questionsFromDraft(draft), [
    { question: '협업 경험', limit: 500, text: '첫 문단\n\n둘째 문단' },
  ])
  const review = toRequestQuestions(questionsFromDraft(draft), true)
  assert.equal(review.length, 1)
  assert.equal(review[0].question, '협업 경험')
  assert.equal(review[0].text, '첫 문단\n\n둘째 문단')
})

test('근거 못 찾은 문단 안내: 첨삭 전·첨삭에서 짚은 문장이 있을 때·없을 때 문구가 다르고 경고는 사라지지 않는다', () => {
  assert.match(ungroundedNote(false, 0), /근거를 찾지 못한 문단이 있어요.*첨삭 받기/)
  assert.doesNotMatch(ungroundedNote(true, 2), /첨삭 받기/)
  assert.match(ungroundedNote(true, 2), /근거를 찾지 못한 문단이 있어요/)
  assert.match(ungroundedNote(true, 0), /짚은 문장이 없었지만/)
  assert.match(ungroundedNote(true, 0), /한 번 더 확인/)
})

test('새 초안이 오면 앞 글에 받은 첨삭을 비워, 새 글에 "짚은 문장이 없었다"는 안내가 붙지 않는다', () => {
  const src = readFileSync(
    new URL('../src/features/posting/composables/useCoverQuestions.ts', import.meta.url),
    'utf8',
  )
  const body =
    src.match(/watch\(jobs\.draftJob\.result, \(result\) => \{([\s\S]*?)\n {4}\}\)/)?.[1] ?? ''
  assert.match(body, /draftAnswerText\(/)
  assert.match(body, /clearReview\(c\)/)
})

test('첨삭의 구조 진단: 모르는 상태는 버리고, 예전 결과(진단 없음)는 빈 목록으로 연다', () => {
  const [a, old] = normalizeCoverReview({
    answers: [
      {
        questionTypeLabel: '직무 역량',
        checks: [
          { key: 'ANSWER', label: '질문에 답했나', status: 'GOOD', question: '무시할 질문' },
          {
            key: 'RESULT',
            label: '결과와 근거',
            status: 'MISSING',
            comment: '없어요',
            question: '?',
            hint: '전 → 후 값과 잰 방법',
          },
          { key: 'X', label: '모름', status: 'SCORE' },
        ],
        material: { experience: { id: 3, name: '서버 배포' }, reason: '과정이 더 잘 보여요.' },
      },
      { question: '예전 결과', suggestions: [] },
    ],
  }).answers
  assert.deepEqual(
    a.checks.map((c) => [c.key, c.status, c.question, c.hint]),
    [
      ['ANSWER', 'GOOD', '', ''],
      ['RESULT', 'MISSING', '?', '전 → 후 값과 잰 방법'],
    ],
  )
  assert.equal(a.material.experience.id, 3)
  assert.deepEqual([old.checks, old.material, old.questionType], [[], null, ''])
})

test('다시 쓰기 결과: 글자 수와 넘친 만큼을 세고, 글이 없으면 null', () => {
  const r = normalizeCoverRewrite({
    answers: [{ text: '가나다라', limit: 3, unsupportedSkills: ['Kafka', null] }],
  })
  assert.deepEqual(
    [r.charCount, r.overBy, r.unsupportedSkills, r.isTrimmed],
    [4, 1, ['Kafka'], false],
  )
  assert.equal(
    normalizeCoverRewrite({ answers: [{ text: '글', isTrimmed: true }] }).isTrimmed,
    true,
  )
  assert.equal(normalizeCoverRewrite({ answers: [{ text: '' }] }), null)
  assert.equal(normalizeCoverRewrite(null), null)
  assert.match(requestKey(FEATURES.rewrite, 9, []), /^cover-rewrite-9-/)
})
