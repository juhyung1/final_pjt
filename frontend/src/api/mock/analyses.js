// 직무 분석(F1305, JL07)의 mock 응답. adapter.js 가 불러 쓴다. 점수와 브리핑 문장은 모두 가짜 값이다.
// 직무 id 1~4 는 직무 mock, 근거로 이어지는 경험·체크아웃 id 는 경험 mock(experiences.js)과 같다.
// 근거는 분석 기간 안의 기록만 쓴다. 처음에는 분석이 하나도 없다. "분석하기"를 누르면 아래 점수표 A 로 분석이 만들어지고,
// 다시 분석할 때마다 점수표 B 로 만들어진다. 새로고침하면 처음 상태로 돌아간다.
import { peekExperienceData } from './experiences'
import { SNAPSHOTS as COMPARE_SNAPSHOTS, builtSnapshots } from './compare'

// 직무별 핵심 역량 id (직무 mock 과 같다). 근거 목록에서 이 직무와 이어진 역량 태그만 보여 주려고 쓴다.
const CORE_COMPETENCY_IDS = {
  1: [1, 2, 7, 5, 10],
  2: [4, 1, 7, 9, 10],
  3: [2, 6, 3, 8, 10],
  4: [5, 3, 8, 9, 7],
}

const ROLE_NAMES = {
  1: '백엔드 개발자',
  2: '프론트엔드 개발자',
  3: '데이터 분석가',
  4: 'QA 엔지니어',
}

// 점수표. evidence 는 직무별 근거(경험·체크아웃 id)이고 개수는 evidenceCount 와 같다.
const SCORE_TABLES = [
  // A: 첫 분석. 4분면 세 곳에 점이 찍히고, 근거가 없는 직무 하나는 보류다.
  [
    {
      jobRoleId: 1,
      experienceScore: 72.5,
      preferenceScore: 85,
      preferenceDays: 3,
      quadrant: 'NEXT_CANDIDATE',
      holdReason: null,
      evidence: [
        ['EXPERIENCE', 5],
        ['CHECKIN', 1],
        ['EXPERIENCE', 4],
        ['EXPERIENCE', 2],
      ],
    },
    {
      jobRoleId: 2,
      experienceScore: 37.5,
      preferenceScore: 80,
      preferenceDays: 2,
      quadrant: 'EXPAND_EXPERIENCE',
      holdReason: null,
      evidence: [
        ['EXPERIENCE', 3],
        ['CHECKIN', 2],
        ['EXPERIENCE', 5],
      ],
    },
    {
      jobRoleId: 3,
      experienceScore: 65,
      preferenceScore: 35,
      preferenceDays: 2,
      quadrant: 'CHECK_PREFERENCE',
      holdReason: null,
      evidence: [
        ['EXPERIENCE', 4],
        ['EXPERIENCE', 2],
        ['EXPERIENCE', 1],
      ],
    },
    {
      jobRoleId: 4,
      experienceScore: null,
      preferenceScore: null,
      preferenceDays: 0,
      quadrant: null,
      holdReason: 'NO_EVIDENCE',
      evidence: [],
    },
  ],
  // B: 다시 분석한 결과. 나머지 4분면 한 곳이 채워지고, 선호 응답이 모자란 보류가 생긴다.
  [
    {
      jobRoleId: 1,
      experienceScore: 75,
      preferenceScore: 88,
      preferenceDays: 3,
      quadrant: 'NEXT_CANDIDATE',
      holdReason: null,
      evidence: [
        ['EXPERIENCE', 5],
        ['CHECKIN', 1],
        ['EXPERIENCE', 4],
        ['EXPERIENCE', 2],
      ],
    },
    {
      jobRoleId: 2,
      experienceScore: 55,
      preferenceScore: 80,
      preferenceDays: 2,
      quadrant: 'NEXT_CANDIDATE',
      holdReason: null,
      evidence: [
        ['EXPERIENCE', 3],
        ['CHECKIN', 2],
        ['EXPERIENCE', 5],
      ],
    },
    {
      jobRoleId: 3,
      experienceScore: 45,
      preferenceScore: 30,
      preferenceDays: 2,
      quadrant: 'LOW_PRIORITY',
      holdReason: null,
      evidence: [
        ['EXPERIENCE', 4],
        ['EXPERIENCE', 2],
        ['EXPERIENCE', 1],
      ],
    },
    {
      jobRoleId: 4,
      experienceScore: 37.5,
      preferenceScore: null,
      preferenceDays: 1,
      quadrant: null,
      holdReason: 'PREFERENCE_DAYS_LT_2',
      evidence: [['EXPERIENCE', 4]],
    },
  ],
]

const snapshots = [] // { id, periodStart, periodEnd, signature, table }
const snapshotIdByKey = new Map() // Idempotency-Key → 스냅샷 id
let nextSnapshotId = 44

// 처음부터 있는 분석 이력(38~43). "분석 없음" 화면(최신 분석 404)은 그대로 두고, 이력(GET /analyses)에만 나온다.
// 41~43 은 전후 비교 mock(compare.js)과 같은 점수이고, 실험 mock 의 분석 id 와 맞다. 38~40 은 직접 분석한 것으로,
// 38 은 오래됨(STALE), 39 는 근거가 지워진 분석(INVALIDATED)이다. 만든 시각은 모두 분석 기간 끝날 9시로 둔 가짜 값이다.
function seedScores(scoreByRole) {
  return Object.entries(scoreByRole).map(([roleId, s]) => ({
    jobRoleId: Number(roleId),
    jobRoleName: ROLE_NAMES[roleId],
    experienceScore: s.experience,
    preferenceScore: s.preference,
    evidenceCount: 0,
    preferenceDays: 0,
    quadrant: s.quadrant,
    holdReason:
      s.experience === null
        ? 'EXPERIENCE_COUNT_LT_2'
        : s.preference === null
          ? 'PREFERENCE_DAYS_LT_2'
          : null,
  }))
}

const none = { experience: null, preference: null, quadrant: null }
const seedHistory = [
  {
    id: 38,
    status: 'STALE',
    periodStart: '2026-10-20',
    periodEnd: '2026-11-02',
    scores: seedScores({
      1: { experience: 25, preference: null, quadrant: null },
      2: { experience: 10, preference: null, quadrant: null },
      3: { experience: 25, preference: null, quadrant: null },
      4: none,
    }),
  },
  {
    id: 39,
    status: 'INVALIDATED',
    periodStart: '2026-10-27',
    periodEnd: '2026-11-09',
    scores: seedScores({
      1: { experience: 30, preference: null, quadrant: null },
      2: { experience: 15, preference: null, quadrant: null },
      3: { experience: 30, preference: null, quadrant: null },
      4: none,
    }),
  },
  {
    id: 40,
    status: 'CURRENT',
    periodStart: '2026-11-03',
    periodEnd: '2026-11-16',
    scores: seedScores({
      1: { experience: 37.5, preference: null, quadrant: null },
      2: { experience: 20, preference: null, quadrant: null },
      3: { experience: 37.5, preference: null, quadrant: null },
      4: { experience: 10, preference: null, quadrant: null },
    }),
  },
  ...[41, 42, 43].map((id) => ({
    id,
    status: 'CURRENT',
    periodStart: COMPARE_SNAPSHOTS[id].periodStart,
    periodEnd: COMPARE_SNAPSHOTS[id].periodEnd,
    scores: seedScores(COMPARE_SNAPSHOTS[id].scores),
  })),
].map((s) => ({ ...s, createdAt: `${s.periodEnd}T09:00:00` }))

// 서버처럼 시간대 없는 지금 시각(YYYY-MM-DDTHH:mm:ss, 브라우저 로컬).
function nowText() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

function error(status, code, message, fieldErrors = []) {
  return { status, data: { code, message, fieldErrors, requestId: 'mock' } }
}

// 경험을 만들거나 고치면 달라지는 값. 스냅샷을 만들 때와 달라졌으면 "오래됨"이다.
function inputSignature() {
  const { experiences, checkins } = peekExperienceData()
  return JSON.stringify([experiences.map((e) => [e.id, e.revision]), checkins])
}

// 근거로 쓴 기록이 지워졌으면 "무효", 기록이 바뀌었으면 "오래됨", 아니면 "최신".
function statusOf(snapshot) {
  const { experiences, checkins } = peekExperienceData()
  const lost = snapshot.table.some((row) =>
    row.evidence.some(([type, id]) =>
      type === 'EXPERIENCE'
        ? !experiences.some((e) => e.id === id)
        : !checkins.some((c) => c.id === id),
    ),
  )
  if (lost) return 'INVALIDATED'
  return snapshot.signature === inputSignature() ? 'CURRENT' : 'STALE'
}

// 새 분석은 지금 남아 있는 기록 중 분석 기간(periodStart~periodEnd) 안의 것만 근거로 삼는다.
// 지워졌거나 기간 밖인 기록은 근거에서 빠진다. 근거가 하나도 안 남은 직무는 보류(NO_EVIDENCE)로 바꾼다.
function liveTable(table, periodStart, periodEnd) {
  const { experiences, checkins } = peekExperienceData()
  const usable = ([type, id]) => {
    const record =
      type === 'EXPERIENCE'
        ? experiences.find((e) => e.id === id)
        : checkins.find((c) => c.id === id)
    return Boolean(record) && record.doneDate >= periodStart && record.doneDate <= periodEnd
  }
  return table.map((row) => {
    const evidence = row.evidence.filter(usable)
    if (evidence.length > 0) return { ...row, evidence }
    return {
      ...row,
      evidence,
      experienceScore: null,
      preferenceScore: null,
      preferenceDays: 0,
      quadrant: null,
      holdReason: 'NO_EVIDENCE',
    }
  })
}

function scoreView(row) {
  const { evidence, ...score } = row
  return { ...score, jobRoleName: ROLE_NAMES[row.jobRoleId], evidenceCount: evidence.length }
}

function snapshotView(snapshot) {
  return {
    id: snapshot.id,
    status: statusOf(snapshot),
    periodStart: snapshot.periodStart,
    periodEnd: snapshot.periodEnd,
    exploreGoal: 'COMPARE',
    formulaVersion: 'f1',
    dictionaryVersion: 'v1',
    createdAt: snapshot.createdAt,
    scores: snapshot.table.map(scoreView),
  }
}

function firstLine(text, max = 60) {
  const line = String(text).split('\n')[0]
  return line.length > max ? `${line.slice(0, max)}…` : line
}

// 근거 한 줄. 지금 경험 mock 에 있는 기록으로 만든다(없어진 기록은 건너뛴다).
function evidenceItem([type, id], jobRoleId) {
  const { experiences, checkins, competencies } = peekExperienceData()
  const core = CORE_COMPETENCY_IDS[jobRoleId] ?? []
  const nameOf = (competencyId) =>
    competencies.find((c) => c.id === competencyId)?.displayName ?? ''

  if (type === 'CHECKIN') {
    const checkin = checkins.find((c) => c.id === id)
    const experience = checkin && experiences.find((e) => e.id === checkin.experienceId)
    if (!checkin || !experience) return null
    return {
      sourceType: 'CHECKIN',
      sourceId: checkin.id,
      experienceId: experience.id,
      doneDate: checkin.doneDate,
      title: firstLine(experience.task),
      reason: checkin.reason,
      immersion: checkin.immersion,
      retryIntent: checkin.retryIntent,
    }
  }
  const experience = experiences.find((e) => e.id === id)
  if (!experience) return null
  return {
    sourceType: 'EXPERIENCE',
    sourceId: experience.id,
    experienceId: experience.id,
    doneDate: experience.doneDate,
    title: firstLine(experience.task),
    competencies: experience.competencies
      .filter((t) => core.includes(t.competencyId))
      .map((t) => ({
        competencyId: t.competencyId,
        displayName: nameOf(t.competencyId),
        level: t.level,
      })),
  }
}

function evidenceView(snapshot, row) {
  const items = row.evidence.map((ref) => evidenceItem(ref, row.jobRoleId)).filter(Boolean)
  const nextQuestions = []
  if (row.holdReason === 'NO_EVIDENCE') {
    nextQuestions.push('이 직무와 가까운 작업을 해본 적이 있나요? 있다면 경험으로 기록해 보세요.')
  } else if (row.holdReason) {
    nextQuestions.push('이 작업을 다시 해보고 싶은가요? 1분 체크아웃으로 남겨 주세요.')
  }
  return { jobRoleId: row.jobRoleId, evidences: items, nextQuestions }
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: object, body: object, idempotencyKey?: string, loggedIn: boolean }} req
 */
export function handleAnalysisRequest({
  method,
  url,
  params = {},
  body,
  idempotencyKey,
  loggedIn,
}) {
  const match = url.match(/^\/analyses(?:\/(latest|compare|\d+)(?:\/roles\/(\d+)\/evidence)?)?$/)
  if (!match) return null
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
  const [, segment, roleSegment] = match

  if (method === 'post' && !segment) {
    const errors = []
    if (!DATE_PATTERN.test(body.periodStart ?? '')) {
      errors.push({ field: 'periodStart', reason: '시작일을 입력해 주세요.' })
    }
    if (!DATE_PATTERN.test(body.periodEnd ?? '')) {
      errors.push({ field: 'periodEnd', reason: '종료일을 입력해 주세요.' })
    }
    if (!errors.length && body.periodStart > body.periodEnd) {
      errors.push({ field: 'periodStart', reason: '시작일이 종료일보다 늦어요.' })
    }
    if (errors.length) {
      return error(400, 'VALIDATION_ERROR', '분석 기간을 확인해 주세요.', errors)
    }
    // 같은 Idempotency-Key 면 새로 만들지 않고 처음 만든 분석을 돌려준다.
    const existing = idempotencyKey && snapshotIdByKey.get(idempotencyKey)
    const reused = existing && snapshots.find((s) => s.id === existing)
    if (reused) return { status: 201, data: snapshotView(reused) }

    if (peekExperienceData().experiences.length === 0) {
      return error(
        400,
        'ANALYSIS_NO_RECORDS',
        '분석할 경험 기록이 없어요. 경험을 먼저 기록해 주세요.',
      )
    }
    const snapshot = {
      id: nextSnapshotId++,
      periodStart: body.periodStart,
      periodEnd: body.periodEnd,
      createdAt: nowText(),
      signature: inputSignature(),
      table: liveTable(
        SCORE_TABLES[Math.min(snapshots.length, SCORE_TABLES.length - 1)],
        body.periodStart,
        body.periodEnd,
      ),
    }
    snapshots.push(snapshot)
    if (idempotencyKey) snapshotIdByKey.set(idempotencyKey, snapshot.id)
    return { status: 201, data: snapshotView(snapshot) }
  }

  if (method !== 'get') return null

  if (!segment) {
    // 실제 서버처럼 { content, page, size, totalElements }. 최신 만든 순(id 내림차순), size 1~50(기본 20).
    const page = params.page === undefined ? 0 : Number(params.page)
    const size = params.size === undefined ? 20 : Number(params.size)
    if (!Number.isInteger(page) || !Number.isInteger(size) || page < 0 || size < 1 || size > 50) {
      return error(400, 'INVALID_PAGE', 'page 는 0 이상, size 는 1~50 사이로 주세요.')
    }
    const all = [
      ...snapshots.map(snapshotView),
      // 회고 저장·"다시 비교"로 만든 분석도 이력에 있어야 변화 흐름에 실험 완료 표시가 남는다
      ...[
        ...seedHistory,
        ...builtSnapshots().map((s) => ({
          ...s,
          scores: seedScores(s.scores),
          createdAt: `${s.periodEnd}T09:00:00`,
        })),
      ].map((s) => ({
        ...s,
        exploreGoal: 'COMPARE',
        formulaVersion: 'f1',
        dictionaryVersion: 'v1',
      })),
    ].sort((a, b) => b.id - a.id)
    return {
      status: 200,
      data: {
        content: all.slice(page * size, page * size + size),
        page,
        size,
        totalElements: all.length,
      },
    }
  }

  if (segment === 'latest') {
    const latest = snapshots[snapshots.length - 1]
    return latest
      ? { status: 200, data: snapshotView(latest) }
      : error(404, 'ANALYSIS_NOT_FOUND', '아직 분석이 없어요.')
  }

  if (segment === 'compare') return null

  const snapshot = snapshots.find((s) => s.id === Number(segment))
  if (!snapshot) return error(404, 'ANALYSIS_NOT_FOUND', '분석을 찾을 수 없어요.')
  if (!roleSegment) return { status: 200, data: snapshotView(snapshot) }

  const row = snapshot.table.find((r) => r.jobRoleId === Number(roleSegment))
  if (!row) return error(404, 'ANALYSIS_ROLE_NOT_FOUND', '이 분석에 없는 직무예요.')
  return { status: 200, data: evidenceView(snapshot, row) }
}

/**
 * 이 분석에서 가장 최근에 요청한 BRIEFING 작업(id 가 가장 큰 것). 없으면 null.
 * 서버의 GET /analyses/{id}/briefing 이 같은 규칙으로 고른다.
 * @param {Iterable<{ id: number, feature: string, snapshotId?: number | null }>} jobs
 */
export function latestBriefingJob(jobs, snapshotId) {
  let latest = null
  for (const job of jobs) {
    if (job.feature !== 'BRIEFING' || job.snapshotId !== snapshotId) continue
    if (!latest || job.id > latest.id) latest = job
  }
  return latest
}

/** feature=BRIEFING 인 AI 작업의 성공 결과(AI 활용 문서 3.1절의 가상 응답 모양). 문장은 모두 가짜다. */
export function briefingResult(snapshotId) {
  return {
    analysisId: snapshotId ?? null,
    status: 'PARTIAL',
    summary:
      '백엔드 직무는 경험과 선호가 모두 높게 나왔어요. 프론트엔드는 하고 싶은 마음은 크지만 해본 경험이 더 필요해 보여요. (mock 응답)',
    claims: [
      {
        text: '목록 조회 API를 설계하고 구현한 기록이 있어요.',
        evidenceIds: ['EXP-5', 'EXP-4', 'CHK-1'],
        evidenceType: 'EXPERIENCE',
      },
      {
        text: '로그인·회원가입 화면을 구현한 뒤 다시 해보고 싶다고 답했어요.',
        evidenceIds: ['EXP-3'],
        evidenceType: 'EXPERIENCE',
      },
    ],
    uncertainties: ['QA 직무는 이 기간에 이어지는 기록이 적어서 판단하기 어려워요.'],
    nextQuestions: ['테스트를 직접 설계해 본 작업이 있나요?'],
  }
}
