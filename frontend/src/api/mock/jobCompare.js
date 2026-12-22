// D4 직무 비교(POST /ai-jobs feature=JOB_COMPARE)의 mock. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 서버(AiJobService.createJobCompare)의 접수 규칙을 같은 순서로 따른다:
//   회원만(401) → 직무 두 개가 서로 달라야(400 JOB_COMPARE_INVALID) → 같은 키는 같은 쌍이면 처음 작업, 다른 쌍이면 409 IDEMPOTENCY_KEY_REUSED
//   → 없는 직무 404 JOB_ROLE_NOT_FOUND → 한쪽이라도 근거가 없으면 409 JOB_COMPARE_EVIDENCE_EMPTY → 하루 한도 429 AI_RATE_LIMITED.
// 화면 확인용 약속: 직무 4(QA)가 낀 쌍은 근거 없음 409, 직무 1·3 쌍은 처음 작업이 AI_INVALID_OUTPUT 으로 실패하고 "다시 시도"하면 성공한다.
// 근거 id 는 실제 응답과 같은 NCS-·BASE-·REQ- 모양이다(NCS·BASE 는 WORK·COMPETENCY, REQ 는 POSTING 근거).

export const DAILY_LIMIT = 20

/** GET /ai-jobs/quota 의 mock 응답. 서버처럼 remaining 은 0 아래로 내려가지 않고, 다시 채워지는 시각은 다음 자정이다. */
export function mockAiQuota(used, { unlimited = false, now = new Date() } = {}) {
  const resetsAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return {
    limit: DAILY_LIMIT,
    used,
    remaining: Math.max(DAILY_LIMIT - used, 0),
    resetsAt: resetsAt.toISOString(),
    unlimited,
  }
}

const NAMES = { 1: '백엔드 개발자', 2: '프론트엔드 개발자', 3: '데이터 분석가', 4: 'QA 엔지니어' }

// 직무 4 는 근거 조각이 없다(서버의 unusableRoleKeys 와 같은 경우).
const EVIDENCE_BY_ROLE = {
  1: {
    focus: '서버에서 데이터를 처리하는 일',
    work: '서버에서 요청을 받아 데이터를 읽고 쓰는 API를 만들고, 오류와 느린 쿼리를 살펴요.',
    competency: 'API 설계, SQL 작성, 테스트 설계처럼 서버 쪽 기본기가 중심이에요.',
    posting:
      '공고는 API 설계와 구현, 관계형 데이터베이스 질의, 소스 코드 버전 관리를 자주 요구해요.',
    ncs: [
      {
        unit: '응용SW 기초 기술 활용',
        text: '프로그래밍 언어와 데이터베이스로 서버 기능을 구현한다.',
      },
      {
        unit: '서버 프로그램 구현',
        text: '요청을 처리하는 서버 프로그램을 설계하고 오류를 처리한다.',
      },
    ],
    base: [
      { unit: 'API 설계와 구현', text: '입력 검증과 오류 응답 형식을 정해 API를 만든다.' },
      { unit: '관계형 데이터베이스 질의 작성', text: '조인과 인덱스를 고려해 질의를 작성한다.' },
      { unit: '테스트 코드 작성', text: '단위 테스트로 규칙이 맞는지 확인한다.' },
    ],
    req: [
      { skill: 'API 설계', text: 'REST API를 설계하고 구현한 경험이 있는 분' },
      { skill: 'SQL 작성', text: '관계형 데이터베이스 설계와 SQL 작성 경험' },
      { skill: '버전 관리', text: 'Git으로 협업해 본 경험 (우대)' },
    ],
  },
  2: {
    focus: '화면을 만들고 서버와 잇는 일',
    work: '사용자가 보는 화면을 만들고, 서버 API를 불러와 보여 주고, 접근성과 화면 오류를 살펴요.',
    competency: '화면 구현, API 연동, 팀원·디자이너와 협업이 중심이에요.',
    posting: '공고는 화면 구현, API 연동, 협업 경험을 자주 요구해요.',
    ncs: [
      { unit: 'UI 구현', text: '디자인 시안에 맞춰 사용자 화면을 구현한다.' },
      { unit: '웹 애플리케이션 개발', text: '화면과 서버 API를 연동해 웹 서비스를 만든다.' },
    ],
    base: [
      { unit: '화면 구현', text: '컴포넌트로 나눠 화면을 구현한다.' },
      { unit: 'API 연동', text: '서버 응답과 오류를 화면에 맞게 처리한다.' },
      { unit: '팀원·디자이너와 협업', text: '시안을 보고 구현 범위를 맞춘다.' },
    ],
    req: [
      { skill: '화면 구현', text: 'Vue 또는 React로 화면을 만든 경험' },
      { skill: 'API 연동', text: 'REST API를 연동해 본 경험' },
      { skill: '협업', text: '디자이너와 협업한 경험 (우대)' },
    ],
  },
  3: {
    focus: '데이터를 모아 해석하는 일',
    work: '데이터를 모아 정리하고, 질문에 맞는 지표를 만들어 결과를 문서와 차트로 전해요.',
    competency: '요구사항 분석, 데이터 질의, 시각화, 문서 작성이 중심이에요.',
    posting: '공고는 SQL 질의, 데이터 시각화, 분석 결과 문서화를 자주 요구해요.',
    ncs: [
      { unit: '데이터 분석', text: '데이터를 수집·정제하고 목적에 맞게 분석한다.' },
      { unit: '분석 결과 보고', text: '분석 결과를 표와 차트로 정리해 전달한다.' },
    ],
    base: [
      { unit: '분석 요구사항 정의', text: '무엇을 알고 싶은지 질문으로 정리한다.' },
      { unit: '데이터 질의와 추출', text: 'SQL로 필요한 데이터를 추출한다.' },
      { unit: '데이터 시각화', text: '차트로 추세와 차이를 보여 준다.' },
    ],
    req: [
      { skill: 'SQL 작성', text: 'SQL로 데이터를 추출·집계한 경험' },
      { skill: '데이터 시각화', text: '대시보드나 차트로 결과를 전달한 경험' },
      { skill: '문서 작성', text: '분석 결과를 문서로 정리한 경험 (우대)' },
    ],
  },
}

function error(status, code, message) {
  return { status, data: { code, message, fieldErrors: [], requestId: 'mock' } }
}

/** 두 직무 id(양의 정수 두 개, 서로 달라야 함)를 작은 쪽이 a 가 되게 정렬한다. 아니면 null. */
export function jobComparePair(body) {
  const ids = body?.jobRoleIds
  if (!Array.isArray(ids) || ids.length !== 2) return null
  const [x, y] = ids
  if (![x, y].every((id) => Number.isInteger(id) && id > 0) || x === y) return null
  return x < y ? { a: x, b: y } : { a: y, b: x }
}

const samePair = (p, q) => p !== null && q !== null && p.a === q.a && p.b === q.b

/**
 * POST /ai-jobs 접수 검사. 문제가 없으면 null(새 작업을 만들거나, existing 이 있으면 처음 작업을 돌려준다).
 * existing 은 같은 Idempotency-Key 로 이미 만든 작업({ feature, pair })이다.
 */
export function checkJobCompareRequest({
  body,
  loggedIn,
  existing = null,
  usedToday = 0,
  unlimited = false,
}) {
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  const pair = jobComparePair(body)
  if (!pair) return error(400, 'JOB_COMPARE_INVALID', '서로 다른 직무 두 개를 골라 주세요.')
  if (existing) {
    return existing.feature === 'JOB_COMPARE' && samePair(existing.pair, pair)
      ? null
      : error(409, 'IDEMPOTENCY_KEY_REUSED', '같은 요청 키를 다른 요청에 쓸 수 없어요.')
  }
  if (![pair.a, pair.b].every((id) => Object.hasOwn(NAMES, id)))
    return error(404, 'JOB_ROLE_NOT_FOUND', '직무를 찾을 수 없어요.')
  if (![pair.a, pair.b].every((id) => Object.hasOwn(EVIDENCE_BY_ROLE, id)))
    return error(409, 'JOB_COMPARE_EVIDENCE_EMPTY', '비교할 근거가 없는 직무가 있어요.')
  if (!unlimited && usedToday >= DAILY_LIMIT)
    return error(
      429,
      'AI_RATE_LIMITED',
      `오늘 AI 요청 한도(${DAILY_LIMIT}회)를 다 썼어요. 내일 다시 요청할 수 있어요.`,
    )
  return null
}

// 직무 1·3 쌍의 처음 작업은 한 번 실패하게 둔다(화면의 실패·"다시 시도"를 확인하려는 약속).
const FAIL_ONCE = '1-3'
const failedOnce = new Set()

/** 새 작업을 만들 때 호출한다. 처음 작업이 실패해야 하는 쌍이면 실패 코드를 돌려준다(아니면 null). */
export function registerCompareJob(pair) {
  const key = `${pair.a}-${pair.b}`
  if (key !== FAIL_ONCE || failedOnce.has(key)) return null
  failedOnce.add(key)
  return 'AI_INVALID_OUTPUT'
}

// 근거 id 는 직무별로 겹치지 않게 직무 id 를 섞는다(NCS-11, BASE-12, REQ-101 …).
const ncsId = (role, i) => `NCS-${role}${i + 1}`
const baseId = (role, i) => `BASE-${role}${i + 1}`
const reqId = (role, i) => `REQ-${role}0${i + 1}`

function evidenceOf(role) {
  const data = EVIDENCE_BY_ROLE[role]
  const evidence = {}
  data.ncs.forEach(
    (e, i) => (evidence[ncsId(role, i)] = { type: 'NCS', title: e.unit, text: e.text }),
  )
  data.base.forEach(
    (e, i) => (evidence[baseId(role, i)] = { type: 'BASE', title: e.unit, text: e.text }),
  )
  data.req.forEach(
    (e, i) => (evidence[reqId(role, i)] = { type: 'REQ', title: e.skill, text: e.text }),
  )
  return evidence
}

/** 서버 SUCCEEDED result 와 같은 모양의 가짜 결과. 두 직무 모두 근거가 있는 쌍만 부른다. */
export function jobCompareResult(pair) {
  const [a, b] = [pair.a, pair.b]
  const side = (role, field, ids) => ({
    text: EVIDENCE_BY_ROLE[role][field],
    evidenceIds: ids(role),
  })
  const workIds = (role) => [ncsId(role, 0), ncsId(role, 1)]
  const competencyIds = (role) => [baseId(role, 0), baseId(role, 1)]
  const postingIds = (role) => [reqId(role, 0), reqId(role, 1)]
  return {
    jobRoles: [
      { key: 'a', id: a, name: NAMES[a] },
      { key: 'b', id: b, name: NAMES[b] },
    ],
    summary: `${NAMES[a]}는 ${EVIDENCE_BY_ROLE[a].focus}이 중심이고, ${NAMES[b]}는 ${EVIDENCE_BY_ROLE[b].focus}이 중심이에요.`,
    items: [
      {
        aspect: 'WORK',
        label: '하는 일',
        a: side(a, 'work', workIds),
        b: side(b, 'work', workIds),
      },
      {
        aspect: 'COMPETENCY',
        label: '필요한 역량',
        a: side(a, 'competency', competencyIds),
        b: side(b, 'competency', competencyIds),
      },
      {
        aspect: 'POSTING',
        label: '공고가 요구하는 것',
        a: side(a, 'posting', postingIds),
        b: side(b, 'posting', postingIds),
      },
    ],
    uncertainties: ['공고 표본이 적어서 회사마다 요구가 다를 수 있어요.'],
    baseline: {
      label: '신입 기준선',
      a: [0, 1, 2].map((i) => baseId(a, i)),
      b: [0, 1, 2].map((i) => baseId(b, i)),
    },
    evidence: { ...evidenceOf(a), ...evidenceOf(b) },
  }
}
