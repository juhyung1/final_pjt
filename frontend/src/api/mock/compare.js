// 분석 전후 비교(JL10)의 mock 응답: GET /analyses/compare?before=&after=. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 분석 스냅샷 41·42·43 의 직무별 점수를 아래에 고정해 두고, 두 스냅샷을 비교한다.
// 실험 mock(experiments.js)의 실험 3(완료, 41 → 42)과 방금 회고를 저장한 실험(시작 때 42 → 회고 후 43)을 비교할 수 있다.
// 43 은 프론트엔드 직무(2)만 점수가 바뀌고, 백엔드 직무(1)는 점수는 같고 새 근거만 생긴다.
// 데이터 분석가·QA 직무의 실험은 "달라진 점이 아직 없어요"를 확인할 수 있다.

const ROLE_NAMES = {
  1: '백엔드 개발자',
  2: '프론트엔드 개발자',
  3: '데이터 분석가',
  4: 'QA 엔지니어',
}

const SNAPSHOTS = {
  41: {
    id: 41,
    periodStart: '2026-11-10',
    periodEnd: '2026-11-23',
    scores: {
      1: { experience: 37.5, preference: null, quadrant: null },
      2: { experience: 20, preference: null, quadrant: null },
      3: { experience: 37.5, preference: null, quadrant: null },
      4: { experience: 10, preference: null, quadrant: null },
    },
  },
  42: {
    id: 42,
    periodStart: '2026-11-17',
    periodEnd: '2026-11-30',
    scores: {
      1: { experience: 37.5, preference: null, quadrant: null },
      2: { experience: 20, preference: null, quadrant: null },
      3: { experience: 62, preference: 70, quadrant: 'NEXT_CANDIDATE' },
      4: { experience: 10, preference: null, quadrant: null },
    },
  },
  43: {
    id: 43,
    periodStart: '2026-11-24',
    periodEnd: '2026-12-07',
    scores: {
      1: { experience: 37.5, preference: null, quadrant: null },
      2: { experience: 41.5, preference: 60, quadrant: 'EXPAND_EXPERIENCE' },
      3: { experience: 62, preference: 70, quadrant: 'NEXT_CANDIDATE' },
      4: { experience: 10, preference: null, quadrant: null },
    },
  },
}

// 새 근거(후 분석에만 있는 근거). 백엔드(W2-03)와 같이 경험(EXPERIENCE)·체크인(CHECKIN)만 온다.
// experimentId 는 백엔드에서 지금 늘 null 이다(v1 공식이 회고를 쓰지 않음). date 는 기록한 날짜,
// 체크인의 title 은 그날 한 경험의 할 일이다.
function newEvidenceOf(beforeId, afterId) {
  if (beforeId === 41 && afterId === 42) {
    return [
      {
        sourceType: 'EXPERIENCE',
        sourceId: 2,
        jobRoleId: 3,
        experienceId: 2,
        experimentId: null,
        title: '공개 데이터 월별 추이 차트',
        date: '2026-11-25',
      },
    ]
  }
  // 42 → 43 은 43 의 기간(11/24~12/07) 안에 있는 경험 5와 그 경험의 체크인 1(mock/experiences.js)을 새 근거로 둔다.
  if (beforeId === 42 && afterId === 43) {
    return [
      {
        sourceType: 'EXPERIENCE',
        sourceId: 5,
        jobRoleId: 1,
        experienceId: 5,
        experimentId: null,
        title: '경험 기록 목록 조회 API 설계·구현',
        date: '2026-11-28',
      },
      {
        sourceType: 'CHECKIN',
        sourceId: 1,
        jobRoleId: 1,
        experienceId: 5,
        experimentId: null,
        title: '경험 기록 목록 조회 API 설계·구현',
        date: '2026-11-28',
      },
    ]
  }
  return []
}

// 점수가 없는 축의 이유. mock 은 선호만 비어 있어서 체크인 일수 부족으로 둔다.
function holdOf(score) {
  if (score.experience === null) return 'EXPERIENCE_COUNT_LT_2'
  return score.preference === null ? 'PREFERENCE_DAYS_LT_2' : null
}

function error(status, code, message) {
  return { status, data: { code, message, fieldErrors: [], requestId: 'mock' } }
}

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: object, loggedIn: boolean }} req
 */
export function handleCompareRequest({ method, url, params = {}, loggedIn }) {
  if (url !== '/analyses/compare' || method !== 'get') return null
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  const beforeId = Number(params.before)
  const afterId = Number(params.after)
  if (!Number.isInteger(beforeId) || !Number.isInteger(afterId)) {
    return {
      status: 400,
      data: {
        code: 'VALIDATION_ERROR',
        message: '비교할 두 분석을 알려 주세요.',
        fieldErrors: [{ field: 'before', reason: 'before 와 after 가 필요해요.' }],
        requestId: 'mock',
      },
    }
  }
  const before = SNAPSHOTS[beforeId]
  const after = SNAPSHOTS[afterId]
  if (!before || !after) return error(404, 'ANALYSIS_NOT_FOUND', '분석을 찾을 수 없어요.')

  const roles = Object.keys(ROLE_NAMES).map((key) => {
    const roleId = Number(key)
    const b = before.scores[roleId]
    const a = after.scores[roleId]
    return {
      jobRoleId: roleId,
      jobRoleName: ROLE_NAMES[roleId],
      experience: { before: b.experience, after: a.experience },
      preference: { before: b.preference, after: a.preference },
      quadrant: { before: b.quadrant, after: a.quadrant },
      holdReason: { before: holdOf(b), after: holdOf(a) },
    }
  })
  const summary = (s) => ({
    id: s.id,
    status: s.status ?? 'CURRENT',
    periodStart: s.periodStart,
    periodEnd: s.periodEnd,
    createdAt: `${s.periodEnd}T09:00:00`,
  })
  return {
    status: 200,
    data: {
      before: summary(before),
      after: summary(after),
      roles,
      newEvidence: newEvidenceOf(beforeId, afterId),
    },
  }
}
