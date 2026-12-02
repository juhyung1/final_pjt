// 분석 전후 비교(JL10)의 mock 응답: GET /analyses/compare?before=&after=. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 분석 스냅샷 41·42·43 의 직무별 점수를 아래에 고정해 두고, 두 스냅샷을 비교한다.
// 실험 mock(experiments.js)의 실험 3(완료, 41 → 42)과 방금 회고를 저장한 실험(시작 때 42 → 회고 후 43)을 비교할 수 있다.
// 43 은 프론트엔드 직무(2)만 점수가 바뀌게 했다. 다른 직무의 실험은 "달라진 점이 아직 없어요"를 확인할 수 있다.
import { listMockExperiments } from './experiments'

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

// 새 근거(두 분석 사이에 늘어난 기록). 41 → 42 는 고정 값이고, 42 → 43 은 회고를 저장한 실험에서 만든다.
function newEvidenceOf(beforeId, afterId) {
  if (beforeId === 41 && afterId === 42) {
    return [
      {
        sourceType: 'EXPERIENCE',
        sourceId: 2,
        experienceId: 2,
        jobRoleId: 3,
        title: '공개 데이터 월별 추이 차트',
        date: '2026-11-25',
      },
      {
        sourceType: 'RETRO',
        sourceId: 3,
        experimentId: 3,
        jobRoleId: 3,
        title: '실험 회고: 공개 데이터 하나로 같은 내용을 두 가지 차트로 그려 비교하기',
        date: '2026-11-30',
      },
    ]
  }
  if (beforeId === 42 && afterId === 43) {
    return listMockExperiments()
      .filter((e) => e.afterSnapshotId === 43 && e.jobRoleId === 2 && e.retrospective)
      .map((e) => ({
        sourceType: 'RETRO',
        sourceId: e.id,
        experimentId: e.id,
        jobRoleId: e.jobRoleId,
        title: `실험 회고: ${e.task}`,
        date: String(e.retrospective.createdAt ?? '').slice(0, 10),
      }))
  }
  return []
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
    }
  })
  const summary = (s) => ({ id: s.id, periodStart: s.periodStart, periodEnd: s.periodEnd })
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
