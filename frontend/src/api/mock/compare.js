// 분석 전후 비교(JL10)의 mock 응답: GET /analyses/compare?before=&after=. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 분석 스냅샷 41·42·43 의 직무별 점수를 아래에 고정해 두고, 두 스냅샷을 비교한다.
// 실험 mock(experiments.js)의 실험 3(완료, 41 → 42)과 방금 회고를 저장한 실험(시작 때 42 → 회고 후 43)을 비교할 수 있다.
// 43 은 프론트엔드 직무(2)만 점수가 바뀐다. 다른 직무의 실험은 "달라진 점이 아직 없어요"를 확인할 수 있다.

import { peekExperienceData } from './experiences'

const ROLE_NAMES = {
  1: '백엔드 개발자',
  2: '프론트엔드 개발자',
  3: '데이터 분석가',
  4: 'QA 엔지니어',
}

// 분석 이력 mock(analyses.js)이 같은 점수를 쓰려고 내보낸다.
export const SNAPSHOTS = {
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

// --- 회고 후 분석을 새로 만드는 흐름(POST /experiments/{id}/after-snapshot 을 본뜬 mock) ---
// 만든 분석은 만들 때의 기록 모양(경험 수정 번호·체크아웃)을 기억해 두고, 그 뒤에 기록이 바뀌면 STALE 로 돌려준다.
// 41~43 은 고정 분석이라 늘 CURRENT 다.
const builtSignatures = new Map()
let nextBuiltSnapshotId = 100

/** 지금 mock 기록(경험·체크아웃)의 모양. 분석 mock(analyses.js)의 서명과 같은 값이다. */
export function currentRecordSignature() {
  const { experiences, checkins } = peekExperienceData()
  return JSON.stringify([experiences.map((e) => [e.id, e.revision]), checkins])
}

/**
 * 43 번 분석을 바탕으로 새 회고 후 분석을 만든다. bump 면 그 직무의 경험 점수를 올려서 "달라졌다"를 보이게 한다(mock 값).
 * signature 를 주면 그 시점의 기록으로 만든 것으로 본다(회고 저장 때의 모양).
 */
export function createAfterSnapshot({ jobRoleId, signature = currentRecordSignature(), bump = false }) {
  const base = SNAPSHOTS[43]
  const id = nextBuiltSnapshotId++
  const scores = Object.fromEntries(Object.entries(base.scores).map(([k, v]) => [k, { ...v }]))
  const own = scores[jobRoleId]
  if (bump && own && own.experience !== null) own.experience = Math.min(100, own.experience + 5)
  SNAPSHOTS[id] = { ...base, id, scores }
  builtSignatures.set(id, signature)
  return id
}

/** 다시 만든 분석들. 분석 이력 mock(analyses.js)이 이력(GET /analyses)에 함께 보여 준다. */
export function builtSnapshots() {
  return [...builtSignatures.keys()].map((id) => ({
    id,
    status: statusOfSnapshot(id),
    periodStart: SNAPSHOTS[id].periodStart,
    periodEnd: SNAPSHOTS[id].periodEnd,
    scores: SNAPSHOTS[id].scores,
  }))
}

/** 이 mock 이 만든 분석이고 지금 기록과 같으면 true. 서버가 "오늘 만든 최신 분석이면 새로 만들지 않는다"고 하는 경우다. */
export function isCurrentBuilt(id) {
  return builtSignatures.has(id) && statusOfSnapshot(id) === 'CURRENT'
}

function statusOfSnapshot(id) {
  const built = builtSignatures.get(id)
  return built !== undefined && built !== currentRecordSignature() ? 'STALE' : 'CURRENT'
}

// 새 근거(후 분석에만 있는 근거). 백엔드(W2-03)와 같이 경험(EXPERIENCE)·체크아웃(CHECKIN)만 온다.
// experimentId 는 백엔드에서 지금 늘 null 이다(v1 공식이 회고를 쓰지 않음). date 는 기록한 날짜,
// 체크아웃의 title 은 그날 한 경험의 할 일이다.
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
  // 42 → 43 은 새 근거가 없다. mock 기록 중 42 의 기간(~11/30)이 끝난 뒤에 생긴 것이 없어서다.
  // 프론트엔드 직무는 점수만 바뀌고, 다른 직무는 "달라진 점이 아직 없어요"가 나온다.
  return []
}

// 점수가 없는 축의 이유. mock 은 선호만 비어 있어서 체크아웃 일수 부족으로 둔다.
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
    status: s.status ?? statusOfSnapshot(s.id),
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
