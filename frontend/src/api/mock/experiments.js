// 실험(JL08)의 mock 응답: AI 제안 목록·수락, 실험 CRUD, 상태 변경. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 직무 id 1~4 는 직무 mock, 근거로 가리키는 경험 id 1~5 는 경험 mock(experiences.js)과 같다.
// 데이터는 메모리에만 있어서 새로고침하면 처음 상태로 돌아간다.
import { validateRetrospective, validatePlan } from '../experiments'
import { parseRetroLinks, savedRetroLinks } from '../retroLinkRules'
import { createAfterSnapshot, currentRecordSignature, isCurrentBuilt } from './compare'

const ROLE_NAMES = {
  1: '백엔드 개발자',
  2: '프론트엔드 개발자',
  3: '데이터 분석가',
  4: 'QA 엔지니어',
}
const AVAILABLE_MINUTES = 120 // 가짜 주간 가용 시간

// --- AI 제안 ---
// 직무마다 제안 2개. AI 작업을 접수할 때(registerProposalJob) 이 중에서 골라 그 작업의 제안으로 만든다.
const PROPOSAL_TEMPLATES = {
  1: [
    {
      task: '게시글 목록 조회 REST API 한 개 만들기',
      reason: 'API 설계 기록이 있어서 조회 API 하나로 백엔드 일이 맞는지 빨리 볼 수 있어요.',
      budgetMinutes: 60,
      expectedOutput: '동작하는 API 1개와 호출 예시',
      criterion: '요청·응답이 API 문서와 같다',
      retroQuestion: '응답 형식을 정할 때 가장 고민한 점은 무엇이었나요?',
      evidence: [
        {
          id: 'EXP-5',
          sourceType: 'EXPERIENCE',
          sourceId: 5,
          experienceId: 5,
          title: '경험 기록 목록 조회 API 설계·구현',
        },
        {
          id: 'EXP-4',
          sourceType: 'EXPERIENCE',
          sourceId: 4,
          experienceId: 4,
          title: '주문 테이블 설계와 조인 쿼리',
        },
        {
          id: 'CHK-2',
          sourceType: 'CHECKIN',
          sourceId: 2,
          experienceId: 4,
          title: '주문 테이블 설계와 조인 쿼리',
        },
        {
          id: 'REQ-11',
          sourceType: 'POSTING',
          sourceId: 11,
          postingId: 1,
          title: '(가짜 예시 문장) REST API 설계와 구현 경험이 있는 분을 찾습니다.',
        },
      ],
    },
    {
      task: '느린 쿼리 하나를 골라 실행 계획을 읽고 인덱스를 추가해 보기',
      reason: '조인 쿼리 기록을 이어서 성능 쪽 일이 재미있는지 확인할 수 있어요.',
      budgetMinutes: 45,
      expectedOutput: '인덱스 추가 전후 실행 계획 비교 메모',
      criterion: '실행 계획의 읽는 행 수가 줄어든다',
      retroQuestion: '인덱스를 넣은 뒤 무엇이 달라졌나요?',
      evidence: [
        {
          id: 'EXP-4',
          sourceType: 'EXPERIENCE',
          sourceId: 4,
          experienceId: 4,
          title: '주문 테이블 설계와 조인 쿼리',
        },
      ],
    },
  ],
  2: [
    {
      task: '로그인 화면의 입력 오류 문구를 서버 응답과 연결하기',
      budgetMinutes: 60,
      expectedOutput: '오류 문구가 보이는 로그인 화면',
      criterion: '400 응답의 필드별 문구가 입력칸 아래에 보인다',
      retroQuestion: '오류 상태를 나누면서 어렵게 느낀 점은 무엇이었나요?',
      evidence: [
        {
          id: 'EXP-3',
          sourceType: 'EXPERIENCE',
          sourceId: 3,
          experienceId: 3,
          title: '로그인·회원가입 화면 구현',
        },
      ],
    },
    {
      task: '360px 화면에서 깨지는 목록 배치 하나 고치기',
      budgetMinutes: 30,
      expectedOutput: '고치기 전후 화면 캡처 2장',
      criterion: '가로 스크롤 없이 한 열로 보인다',
      retroQuestion: '어떤 규칙으로 배치를 바꿨나요?',
      evidence: [
        {
          id: 'EXP-3',
          sourceType: 'EXPERIENCE',
          sourceId: 3,
          experienceId: 3,
          title: '로그인·회원가입 화면 구현',
        },
      ],
    },
  ],
  3: [
    {
      task: '공개 데이터 하나로 같은 내용을 두 가지 차트로 그려 비교하기',
      budgetMinutes: 90,
      expectedOutput: '차트 2개와 어느 쪽이 읽기 쉬운지 한 줄 메모',
      criterion: '두 차트가 같은 숫자를 보여 준다',
      retroQuestion: '어느 차트가 더 잘 읽혔고, 그 이유는 무엇이었나요?',
      evidence: [
        {
          id: 'EXP-2',
          sourceType: 'EXPERIENCE',
          sourceId: 2,
          experienceId: 2,
          title: '공개 데이터 월별 추이 차트',
        },
      ],
    },
    {
      task: '집계 쿼리 두 개를 작성해 결과를 표로 정리하기',
      budgetMinutes: 45,
      expectedOutput: '쿼리 2개와 결과 표',
      criterion: '손으로 센 값과 쿼리 결과가 같다',
      retroQuestion: '값이 다르게 나온 적이 있었나요?',
      evidence: [
        {
          id: 'EXP-4',
          sourceType: 'EXPERIENCE',
          sourceId: 4,
          experienceId: 4,
          title: '주문 테이블 설계와 조인 쿼리',
        },
      ],
    },
  ],
  4: [
    {
      task: '로그인 화면의 테스트 케이스 표 만들기',
      budgetMinutes: 45,
      expectedOutput: '정상·오류 케이스 8개 이상의 표',
      criterion: '각 케이스에 입력과 기대 결과가 적혀 있다',
      retroQuestion: '케이스를 나눌 때 어떤 기준을 썼나요?',
      evidence: [
        {
          id: 'EXP-1',
          sourceType: 'EXPERIENCE',
          sourceId: 1,
          experienceId: 1,
          title: '서비스 요구사항 정리',
        },
      ],
    },
    {
      task: '요구사항 한 줄을 골라 확인 방법 세 가지 적어 보기',
      budgetMinutes: 30,
      expectedOutput: '요구사항 1줄과 확인 방법 3개',
      criterion: '확인 방법마다 통과·실패를 가를 수 있다',
      retroQuestion: '가장 확인하기 어려웠던 요구사항은 무엇이었나요?',
      evidence: [],
    },
  ],
}

let nextProposalId = 1
const proposalsByJob = new Map() // AI 작업 id → 제안 배열
const proposalsById = new Map() // 제안 id → 제안 (어느 작업의 제안인지 aiJobId 가 들어 있다)
const experimentByProposal = new Map() // 제안 id → 실험 id (중복 수락이면 기존 실험)

/**
 * AI 작업(feature=EXPERIMENT)을 접수할 때 adapter 가 부른다. 직무를 지정했으면 그 직무의 제안 2개,
 * 지정하지 않았으면 백엔드·데이터 직무에서 1개씩(분석 결과에서 고른 것처럼) 만든다. 같은 작업에는 한 번만 만든다.
 */
export function registerProposalJob(aiJobId, jobRoleId) {
  if (proposalsByJob.has(aiJobId)) return
  const role = Number(jobRoleId)
  const picks = PROPOSAL_TEMPLATES[role]
    ? PROPOSAL_TEMPLATES[role].map((template) => [role, template])
    : [
        [1, PROPOSAL_TEMPLATES[1][0]],
        [3, PROPOSAL_TEMPLATES[3][0]],
      ]
  const created = picks.map(([roleId, template]) => ({
    ...template,
    id: nextProposalId++,
    aiJobId,
    jobRoleId: roleId,
    jobRoleName: ROLE_NAMES[roleId],
  }))
  proposalsByJob.set(aiJobId, created)
  for (const proposal of created) proposalsById.set(proposal.id, proposal)
}

// --- 실험 ---
const experiments = [
  {
    id: 4,
    jobRoleId: 4,
    task: '로그인 화면의 테스트 케이스 표 만들기',
    budgetMinutes: 45,
    expectedOutput: '정상·오류 케이스 8개 이상의 표',
    criterion: '각 케이스에 입력과 기대 결과가 적혀 있다',
    status: 'STOPPED',
    stopReason: '이번 주에 시간이 부족해서 다음으로 미뤘어요.',
  },
  {
    id: 3,
    jobRoleId: 3,
    task: '공개 데이터 하나로 같은 내용을 두 가지 차트로 그려 비교하기',
    budgetMinutes: 90,
    expectedOutput: '차트 2개와 어느 쪽이 읽기 쉬운지 한 줄 메모',
    criterion: '두 차트가 같은 숫자를 보여 준다',
    status: 'COMPLETED',
    beforeSnapshotId: 41,
    afterSnapshotId: 42,
    retrospective: {
      actual: '월별 판매량 데이터를 막대와 선으로 각각 그렸어요. 추이는 선이 더 잘 보였어요.',
      outputLink: 'https://example.com/jobslab/charts',
      difficulty: '축 눈금을 맞추는 것이 어려웠어요.',
      retryIntent: 4,
      createdAt: '2026-11-30T21:00:00',
    },
  },
  {
    id: 2,
    jobRoleId: 2,
    task: '로그인 화면의 입력 오류 문구를 서버 응답과 연결하기',
    budgetMinutes: 60,
    expectedOutput: '오류 문구가 보이는 로그인 화면',
    criterion: '400 응답의 필드별 문구가 입력칸 아래에 보인다',
    status: 'IN_PROGRESS',
    beforeSnapshotId: 42,
  },
  {
    id: 1,
    jobRoleId: 1,
    task: '게시글 목록 조회 REST API 한 개 만들기',
    budgetMinutes: 60,
    expectedOutput: '동작하는 API 1개와 호출 예시',
    criterion: '요청·응답이 API 문서와 같다',
    status: 'PLANNED',
  },
]

let nextExperimentId = 5

// 회고를 저장하면 재분석이 끝날 때까지(REANALYSIS_MS) 회고 후 분석 id 가 비어 있다. 끝나면 43 번을 바탕으로 만든 분석이 붙는다.
// S-16 의 "재분석 중이에요" 화면을 확인하려는 값이다.
const REANALYSIS_MS = 8000

function settleReanalysis(e) {
  if (e.reanalysisAt && Date.now() >= e.reanalysisAt) {
    e.afterSnapshotId = createAfterSnapshot({ jobRoleId: e.jobRoleId, signature: e.afterSignature })
    delete e.reanalysisAt
    delete e.afterSignature
  }
}

/** 다른 mock(분석 비교)이 실험을 읽을 때 쓴다. 재분석이 끝난 실험은 회고 후 분석 id 를 채워서 돌려준다. */
export function listMockExperiments() {
  experiments.forEach(settleReanalysis)
  return experiments
}

// 회고 코칭(feature=RETRO) 결과. 실험의 직무에 맞는 가짜 근거(경험 id)와 문장이다. 경험 id 는 경험 mock 과 같다.
const COACHING_EVIDENCE = { 1: [5, 4], 2: [3], 3: [2, 4], 4: [1] }

/** adapter 의 AI 작업(feature=RETRO)이 성공했을 때 돌려줄 가짜 결과. 실험이 없으면 근거 없는 일반 문장이다. */
export function retroCoachingResult(experimentId) {
  const e = experiments.find((item) => item.id === Number(experimentId))
  const evidenceIds = e ? (COACHING_EVIDENCE[e.jobRoleId] ?? []).map((id) => `EXP-${id}`) : []
  return {
    experimentId: Number(experimentId),
    summary: '(가짜 코칭) 회고를 남긴 덕분에 이 직무에서 해본 일이 근거로 더 또렷해졌어요.',
    claims: [
      {
        text: '이번 실험으로 이 직무와 이어지는 기록이 한 건 늘었어요.',
        evidenceIds: e ? [`RETRO-${e.id}`] : [],
      },
      ...(evidenceIds.length
        ? [{ text: '이전 경험과 같은 방향의 작업이라 해 본 정도가 함께 올라갔어요.', evidenceIds }]
        : []),
    ],
    nextActions: [
      '이번 실험에서 어려웠던 점 하나를 골라 같은 크기의 작은 실험으로 다시 해 보세요.',
      '비슷한 일을 다른 날에 한 번 더 하고 1분 체크아웃으로 다시 하고 싶은 정도를 남겨 보세요.',
    ],
  }
}

function view(e) {
  settleReanalysis(e)
  return {
    id: e.id,
    jobRoleId: e.jobRoleId,
    jobRoleName: ROLE_NAMES[e.jobRoleId],
    proposalId: e.proposalId ?? null,
    task: e.task,
    budgetMinutes: e.budgetMinutes,
    expectedOutput: e.expectedOutput ?? '',
    criterion: e.criterion ?? '',
    status: e.status,
    stopReason: e.stopReason ?? null,
    beforeSnapshotId: e.beforeSnapshotId ?? null,
    afterSnapshotId: e.afterSnapshotId ?? null,
    // outputLinks 는 항상 배열, outputLink 는 그 첫 링크(없으면 null). outputLink 만 있는 예전 회고도 같은 모양으로 돌려준다.
    retrospective: e.retrospective
      ? {
          ...e.retrospective,
          outputLink: savedRetroLinks(e.retrospective)[0] ?? null,
          outputLinks: savedRetroLinks(e.retrospective),
        }
      : null,
  }
}

function error(status, code, message, fieldErrors = []) {
  return { status, data: { code, message, fieldErrors, requestId: 'mock' } }
}

const notFound = () => error(404, 'EXPERIMENT_NOT_FOUND', '실험을 찾을 수 없어요.')
const validationError = (errors) =>
  error(400, 'VALIDATION_ERROR', '입력한 내용을 확인해 주세요.', errors)
// 회고 저장은 서버가 VALIDATION_FAILED 로 돌려준다(입력값을 확인해 주세요.).
const validationFailed = (errors) => error(400, 'VALIDATION_FAILED', '입력값을 확인해 주세요.', errors)

// 서버의 재시도 판정: 실제 한 일·어려웠던 점·다시 하고 싶은 정도가 같고 링크 목록이 순서까지 같으면 같은 회고다.
function sameRetro(saved, next) {
  const links = savedRetroLinks(saved)
  return (
    saved.actual === next.actual &&
    links.length === next.outputLinks.length &&
    links.every((link, i) => link === next.outputLinks[i]) &&
    (saved.difficulty ?? null) === next.difficulty &&
    (saved.retryIntent ?? null) === next.retryIntent
  )
}

function planOf(body) {
  return {
    jobRoleId: body.jobRoleId,
    task: body.task,
    budgetMinutes: body.budgetMinutes,
    expectedOutput: body.expectedOutput ?? '',
    criterion: body.criterion ?? '',
  }
}

const STATUS_VALUES = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'STOPPED']

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: object, body: object, loggedIn: boolean }} req
 */
export function handleExperimentRequest({ method, url, params = {}, body, loggedIn }) {
  const retroMatch = url.match(/^\/experiments\/(\d+)\/retrospective$/)
  const afterMatch = url.match(/^\/experiments\/(\d+)\/after-snapshot$/)
  const expMatch = url.match(/^\/experiments(?:\/(\d+)(\/status)?)?$/)
  const proposalMatch = url.match(/^\/experiment-proposals(?:\/(\d+)\/accept)?$/)
  if (!expMatch && !proposalMatch && !retroMatch && !afterMatch) return null
  if (!loggedIn) return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')

  // --- 회고 후 분석 다시 만들기: 완료된 실험만. POST /experiments/{id}/after-snapshot 을 본뜬다(본문 없음, 200 실험 응답) ---
  // 이미 지금 기록으로 만든 최신 분석이면 새로 만들지 않고 같은 afterSnapshotId 를 돌려준다(서버도 같다). 그 밖에는 새로 만든다.
  if (afterMatch) {
    if (method !== 'post') return null
    const experiment = experiments.find((e) => e.id === Number(afterMatch[1]))
    if (!experiment) return notFound()
    if (experiment.status !== 'COMPLETED') {
      return error(409, 'EXPERIMENT_NOT_COMPLETED', "완료한 실험만 '후' 분석을 다시 만들 수 있어요.")
    }
    // 재분석이 아직 끝나지 않았어도 지금 기록으로 바로 새로 만든다.
    const current = experiment.afterSnapshotId
    if (current == null || !isCurrentBuilt(current)) {
      delete experiment.reanalysisAt
      delete experiment.afterSignature
      experiment.afterSnapshotId = createAfterSnapshot({ jobRoleId: experiment.jobRoleId, bump: true })
    }
    return { status: 200, data: view(experiment) }
  }

  // --- 회고 저장: 진행 중인 실험만. 저장하면 실험이 완료로 바뀌고 재분석이 시작된다 ---
  if (retroMatch) {
    if (method !== 'put') return null
    const input = {
      actual: body.actual,
      difficulty: body.difficulty ?? '',
      retryIntent: body.retryIntent ?? null,
    }
    // 서버처럼 입력 검사(400)가 먼저고, 그다음 없는 실험(404), 진행 중이 아닌 실험(409)이다.
    const parsed = parseRetroLinks(body)
    const errors = [...validateRetrospective(input), ...parsed.errors]
    if (errors.length) return validationFailed(errors)
    const experiment = experiments.find((e) => e.id === Number(retroMatch[1]))
    if (!experiment) return notFound()
    const retro = {
      actual: input.actual.trim(),
      outputLink: parsed.links[0] ?? null,
      outputLinks: parsed.links,
      difficulty: input.difficulty.trim() || null,
      retryIntent: input.retryIntent,
    }
    if (experiment.status !== 'IN_PROGRESS') {
      // 이미 완료됐고 같은 회고(링크는 순서까지)를 다시 보내면 재시도로 보고 그대로 200 이다. 아니면 409.
      const saved = experiment.status === 'COMPLETED' ? experiment.retrospective : null
      if (saved && sameRetro(saved, retro)) return { status: 200, data: view(experiment) }
      return error(409, 'EXPERIMENT_NOT_IN_PROGRESS', '진행 중인 실험만 회고를 저장하고 완료할 수 있어요.')
    }
    experiment.status = 'COMPLETED'
    experiment.retrospective = { ...retro, createdAt: new Date().toISOString().slice(0, 19) }
    experiment.afterSnapshotId = null
    // 회고를 저장한 순간의 기록 모양. 이 뒤에 경험·체크아웃을 더하면 회고 후 분석이 STALE 이 된다.
    experiment.afterSignature = currentRecordSignature()
    experiment.reanalysisAt = Date.now() + REANALYSIS_MS
    return { status: 200, data: view(experiment) }
  }

  // --- AI 제안 ---
  if (proposalMatch) {
    const [, proposalId] = proposalMatch
    if (method === 'get' && !proposalId) {
      const aiJobId = Number(params.aiJobId)
      if (!params.aiJobId || Number.isNaN(aiJobId)) {
        return error(400, 'VALIDATION_ERROR', 'aiJobId 가 필요해요.')
      }
      const list = proposalsByJob.get(aiJobId)
      if (!list) return error(404, 'AI_JOB_NOT_FOUND', 'AI 작업을 찾을 수 없어요.')
      // 이미 수락한 제안에는 그때 만든 실험 id(experimentId)가 붙는다.
      const content = list.map((p) => ({
        ...p,
        experimentId: experimentByProposal.get(p.id) ?? null,
      }))
      return { status: 200, data: { content, availableMinutes: AVAILABLE_MINUTES } }
    }
    if (method === 'post' && proposalId) {
      const proposal = proposalsById.get(Number(proposalId))
      if (!proposal) return error(404, 'PROPOSAL_NOT_FOUND', '제안을 찾을 수 없어요.')
      // 이미 수락한 제안이면 새로 만들지 않고 기존 실험을 돌려준다.
      const existing = experiments.find((e) => e.id === experimentByProposal.get(proposal.id))
      if (existing) return { status: 201, data: view(existing) }

      const plan = {
        jobRoleId: proposal.jobRoleId,
        task: body.task ?? proposal.task,
        budgetMinutes: body.budgetMinutes ?? proposal.budgetMinutes,
        expectedOutput: proposal.expectedOutput,
        criterion: proposal.criterion,
      }
      const errors = validatePlan(plan)
      if (errors.length) return validationError(errors)
      const created = {
        id: nextExperimentId++,
        proposalId: proposal.id,
        ...plan,
        task: plan.task.trim(),
        budgetMinutes: Number(plan.budgetMinutes),
        status: 'PLANNED',
      }
      experiments.unshift(created)
      experimentByProposal.set(proposal.id, created.id)
      return { status: 201, data: view(created) }
    }
    return null
  }

  // --- 실험 ---
  const [, idText, statusPart] = expMatch
  const target = idText ? experiments.find((e) => e.id === Number(idText)) : null

  if (!idText && method === 'get') {
    if (params.status && !STATUS_VALUES.includes(params.status)) {
      return error(400, 'VALIDATION_ERROR', '상태 값을 확인해 주세요.')
    }
    const page = Math.max(0, Number(params.page) || 0)
    const size = Math.max(1, Number(params.size) || 10)
    const rows = experiments
      .filter((e) => !params.status || e.status === params.status)
      .sort((a, b) => b.id - a.id)
    return {
      status: 200,
      data: {
        content: rows.slice(page * size, page * size + size).map(view),
        page,
        size,
        totalElements: rows.length,
      },
    }
  }

  if (!idText && method === 'post') {
    const plan = planOf(body)
    const errors = validatePlan(plan, { requireJobRole: true })
    if (!ROLE_NAMES[Number(plan.jobRoleId)] && plan.jobRoleId) {
      errors.push({ field: 'jobRoleId', reason: '없는 직무예요.' })
    }
    if (errors.length) return validationError(errors)
    const created = {
      id: nextExperimentId++,
      ...plan,
      jobRoleId: Number(plan.jobRoleId),
      task: plan.task.trim(),
      budgetMinutes: Number(plan.budgetMinutes),
      status: 'PLANNED',
    }
    experiments.unshift(created)
    return { status: 201, data: view(created) }
  }

  if (!idText) return null
  if (!target) return notFound()

  if (!statusPart && method === 'get') return { status: 200, data: view(target) }

  if (!statusPart && method === 'patch') {
    // 계획 수정은 계획 상태에서만 된다(설계서 확인 필요 13번: 가능한 상태는 미정이라 임시 규칙).
    if (target.status !== 'PLANNED') {
      return error(409, 'EXPERIMENT_NOT_EDITABLE', '시작하기 전의 계획만 고칠 수 있어요.')
    }
    const plan = planOf({ ...target, ...body })
    const errors = validatePlan(plan)
    if (errors.length) return validationError(errors)
    Object.assign(target, {
      task: plan.task.trim(),
      budgetMinutes: Number(plan.budgetMinutes),
      expectedOutput: plan.expectedOutput,
      criterion: plan.criterion,
    })
    return { status: 200, data: view(target) }
  }

  if (!statusPart && method === 'delete') {
    experiments.splice(experiments.indexOf(target), 1)
    return { status: 204, data: null }
  }

  if (statusPart && method === 'patch') {
    const next = body.status
    if (!STATUS_VALUES.includes(next)) {
      return error(400, 'VALIDATION_ERROR', '상태 값을 확인해 주세요.', [
        { field: 'status', reason: '올바른 상태가 아니에요.' },
      ])
    }
    if (next === 'COMPLETED') {
      // 완료는 회고를 저장할 때만 된다(PUT /experiments/{id}/retrospective).
      return error(409, 'RETROSPECTIVE_REQUIRED', '완료하려면 회고를 먼저 저장해 주세요.')
    }
    const allowed = { PLANNED: ['IN_PROGRESS'], IN_PROGRESS: ['STOPPED'] }
    if (!(allowed[target.status] ?? []).includes(next)) {
      return error(409, 'INVALID_STATUS_TRANSITION', '지금 상태에서는 바꿀 수 없어요.')
    }
    if (next === 'STOPPED' && String(body.stopReason ?? '').length > 200) {
      return validationError([{ field: 'stopReason', reason: '이유는 200자까지 적을 수 있어요.' }])
    }
    target.status = next
    if (next === 'IN_PROGRESS') target.beforeSnapshotId = 42
    if (next === 'STOPPED') target.stopReason = body.stopReason?.trim() || null
    return { status: 200, data: view(target) }
  }

  return null
}
