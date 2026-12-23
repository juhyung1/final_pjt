// S-35 자소서 초안·첨삭·다시 쓰기(POST /ai-jobs, feature=COVER_DRAFT·COVER_REVIEW·COVER_REWRITE)의 mock.
// 백엔드(CoverRequests·CoverDraftValidator·CoverReviewValidator)와 같은 모양의 가짜 결과를 만든다.
// 문항 검사 코드·한도는 서버와 같다. 빠진 요구는 공고 요구 이름이 글에 글자로 나오는지로 정한다(서버와 같은 방식).
import { checkHelperPosting, coverMockData } from './postings'

const len = (text) => Array.from(String(text ?? '')).length

/** 요청을 받을 수 없으면 { status, data } 오류, 되면 null. */
export function checkCoverRequest(body) {
  const { error } = coverMockData()
  const review = body.feature !== 'COVER_DRAFT'
  if (!body.postingId) {
    return error(400, 'POSTING_REQUIRED', '자소서를 쓸 공고(postingId)를 골라 주세요.')
  }
  const list = body.questions
  if (!Array.isArray(list) || list.length < 1 || list.length > 3) {
    return error(400, 'COVER_QUESTIONS_INVALID', '문항은 1~3개를 입력해 주세요.')
  }
  for (const q of list) {
    const question = String(q?.question ?? '').trim()
    if (!question || len(question) > 200) {
      return error(400, 'COVER_QUESTIONS_INVALID', '문항은 1~200자로 입력해 주세요.')
    }
    if (!Number.isInteger(q.limit) || q.limit < 100 || q.limit > 2000) {
      return error(400, 'COVER_LIMIT_INVALID', '글자 수 제한은 100~2000자로 입력해 주세요.')
    }
    const text = String(q.text ?? '').trim()
    if (review && (!text || len(text) > 3000)) {
      return error(400, 'COVER_TEXT_INVALID', '첨삭할 글은 문항마다 1~3000자로 입력해 주세요.')
    }
    if (
      body.feature === 'COVER_REWRITE' &&
      !q.answers?.some((a) => String(a?.answer ?? '').trim())
    ) {
      return error(400, 'COVER_ANSWERS_INVALID', '보완 질문에 하나 이상 답해 주세요.')
    }
  }
  return checkHelperPosting(body.postingId)
}

// 구조 진단: 앞의 두 항목만 글에 있는 것으로 본다(직무 역량 문항, 서버 CoverGuide 와 같은 항목).
const CHECKS = [
  ['ANSWER', '질문에 답했나', 'GOOD'],
  [
    'SITUATION',
    '상황과 역할',
    'WEAK',
    '무엇이 얼마나 문제였고, 내가 맡은 범위는 어디까지였나요?',
    '무엇이 얼마나 문제였는지 + 내가 맡은 범위',
  ],
  ['ACTION', '내가 한 행동', 'GOOD'],
  ['PROBLEM', '원인 분석', 'GOOD'],
  [
    'RESULT',
    '결과와 근거',
    'MISSING',
    '전과 후가 어떻게 달라졌고 무엇으로 확인했나요?',
    '전 → 후 값과 잰 방법. 수치가 없으면 확인한 방법',
  ],
  ['LEARNING', '배운 점과 활용', 'GOOD'],
]
const mockChecks = (quote) =>
  CHECKS.map(([key, label, status, question = null, hint = '']) => ({
    key,
    label,
    status,
    quote: status === 'WEAK' ? quote : null,
    comment: `(가짜 예시) ${label}을(를) 글에서 확인했어요.`,
    question,
    hint,
  }))

/** 자소서 초안·첨삭·다시 쓰기의 가짜 결과. */
export function coverLetterResult(feature, body) {
  const { postings, MY_SKILL_IDS, MOCK_EXPERIENCE_IDS, HELPER_EXPERIENCES, TYPE_RANK } =
    coverMockData()
  const posting = postings.find((p) => p.id === Number(body.postingId))
  const reqs = posting?.requirements ?? []
  const base = { postingId: Number(body.postingId), requestHash: 'mock' }

  if (feature === 'COVER_DRAFT') {
    const first = reqs.find((r) => MY_SKILL_IDS.has(r.skillId)) ?? reqs[0]
    const experienceId = first ? (MOCK_EXPERIENCE_IDS[first.skillId] ?? [])[0] : undefined
    const experienceName = experienceId ? HELPER_EXPERIENCES[experienceId] : '내 경험'
    return {
      ...base,
      kind: 'DRAFT',
      promptVersion: 'cover-draft-v1',
      answers: body.questions.map((q, i) => {
        const paragraphs = [
          {
            text: `(가짜 예시) ${experienceName}을 하며 ${first?.skillName ?? '직무 역량'}을(를) 익혔습니다.`,
            experiences: experienceId ? [{ id: experienceId, name: experienceName }] : [],
            requirements: first ? [{ id: first.id, name: first.skillName }] : [],
          },
          {
            text: `(가짜 예시) ${posting?.company ?? '이 회사'}에서 더 성장하고 싶습니다.`,
            experiences: [],
            requirements: [],
          },
        ].map((p) => ({ ...p, grounded: p.experiences.length > 0 }))
        const charCount = paragraphs.reduce((sum, p) => sum + len(p.text), 0)
        return {
          no: i + 1,
          question: q.question,
          limit: q.limit,
          charCount,
          overBy: Math.max(0, charCount - q.limit),
          paragraphs,
        }
      }),
    }
  }

  if (feature === 'COVER_REWRITE') {
    return {
      ...base,
      kind: 'REWRITE',
      promptVersion: 'cover-rewrite-v1',
      answers: body.questions.map((q, i) => {
        const text = [q.text, ...q.answers.map((a) => a.answer)].join('\n\n')
        return {
          no: i + 1,
          question: q.question,
          limit: q.limit,
          text,
          charCount: len(text),
          overBy: Math.max(0, len(text) - q.limit),
          unsupportedSkills: [],
          isTrimmed: false,
        }
      }),
    }
  }

  const all = body.questions
    .map((q) => q.text ?? '')
    .join('\n')
    .toLowerCase()
  const missing = reqs
    .filter((r) => !all.includes(String(r.skillName).toLowerCase()))
    .sort((a, b) => TYPE_RANK[a.requirementType] - TYPE_RANK[b.requirementType] || a.id - b.id)
    .slice(0, 5)
    .map((r) => ({
      requirementId: r.id,
      name: r.skillName,
      competencyName: r.competencyName,
      requirementType: r.requirementType,
      hasExperience: MY_SKILL_IDS.has(r.skillId),
      sentence: `(가짜 예시) ${r.skillName}을(를) 쓴 경험을 한 문장으로 보여 주세요.`,
    }))
  return {
    ...base,
    kind: 'REVIEW',
    promptVersion: 'cover-review-v4',
    missing,
    answers: body.questions.map((q, i) => {
      const text = String(q.text ?? '')
      const count = len(text)
      const [firstSentence, secondSentence = ''] = text
        .split(/(?<=[.!?])\s*/)
        .map((sentence) => sentence.trim())
      const general = '(가짜 예시) 맡은 역할과 결과를 경험 기록과 맞춰 한 문장씩 더해 보세요.'
      // 둘째 문장이 있으면 그 한 곳을 바꾸는 제안도 준다(서버의 suggestionEdits 와 같은 모양)
      const edit = secondSentence && {
        quote: secondSentence,
        text: `(가짜 예시) ${secondSentence.replace(/[.!?]$/, '')}, 결과를 수치로 확인했습니다.`,
      }
      return {
        no: i + 1,
        question: q.question,
        limit: q.limit,
        charCount: count,
        overBy: Math.max(0, count - q.limit),
        questionType: 'JOB_SKILL',
        questionTypeLabel: '직무 역량',
        checks: mockChecks(firstSentence),
        material: null,
        claims:
          len(firstSentence) >= 4
            ? [
                {
                  quote: firstSentence,
                  reason: '(가짜 예시) 경험 기록에서 이 문장의 근거를 찾지 못했어요.',
                  experiences: [{ id: 1, name: HELPER_EXPERIENCES[1] }],
                },
              ]
            : [],
        suggestions: edit ? [edit.text, general] : [general],
        suggestionEdits: edit ? [edit, null] : [null],
      }
    }),
  }
}
