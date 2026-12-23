// 백엔드가 없을 때 쓰는 axios 어댑터. VITE_USE_MOCK=true 일 때만 http.ts 가 연결한다.
// 데이터는 화면 흐름을 확인할 만큼만 두고, 모두 가짜 값이다.
// 실제 API 명세(직무실험실_API명세_초안_v1.3)의 경로·필드 이름을 따른다.
import { AxiosError } from 'axios'
import { briefingResult, handleAnalysisRequest, latestBriefingJob } from './analyses'
import { handleExperienceRequest, peekExperienceData } from './experiences'
import {
  checkSkillTagRequest,
  handleSkillTagRequest,
  registerSkillTagJob,
  textSkillTagResult,
} from './skillTags'
import { handleCompareRequest } from './compare'
import { handleAdminRequest } from './admin'
import {
  assistantConfig,
  assistantHistory,
  assistantResult,
  checkAssistantRequest,
} from './assistant'
import { handleChallengeRequest } from './challenges'
import { handleExperimentRequest, registerProposalJob, retroCoachingResult } from './experiments'
import { handleJobRoleRequest } from './jobRoles'
import {
  checkJobCompareRequest,
  mockAiQuota,
  jobCompareResult,
  jobComparePair,
  registerCompareJob,
} from './jobCompare'
import { checkCoverRequest, coverLetterResult } from './coverLetter'
import {
  checkHelperPosting,
  handleGapRequest,
  handlePostingRequest,
  postingHelperResult,
} from './postings'
import { handleLivePostingRequest } from './liveScraps'
import { handleHomeRequest } from './home'
import { handlePostRequest } from './posts'
import { handleApplicationRequest } from './applications'
import { handleScheduleRequest } from './schedules'
import { createSavedCoverStore } from './savedCoverStore'
import { handleGithubLinkRequest } from './githubLinks'
import { handleGithubConnectionRequest } from './githubConnection'
import { handleShareRequest } from './shares'
import { handleTeamRequest } from './teams'
import { handleFollowRequest } from './follows'
import { handleNotificationRequest, markMockJobSeen, noteMockJobFinished } from './notifications'

const LATENCY_MS = 300
const SESSION_KEY = 'jobslab.mock.user'
const LOGIN_FAIL_LIMIT = 10
const loginFailures = new Map()

// --- 가짜 세션 (새로고침해도 유지되도록 sessionStorage 에 둔다) ---
let sessionUser = readSession()
let mockProfile = {
  weeklyMinutes: null,
  exploreGoal: '',
  projectName: '',
  projectEndDate: null,
  currentRole: '',
}
let mockRoles = []

function readSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY))
  } catch {
    return null
  }
}

function writeSession(user) {
  sessionUser = user
  try {
    if (user) sessionStorage.setItem(SESSION_KEY, JSON.stringify(user))
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // 저장소를 못 쓰는 환경이면 메모리 값만 쓴다.
  }
}

// --- 가짜 AI 작업: PENDING → RUNNING → SUCCEEDED(또는 FAILED) 를 약 4초에 걸쳐 거친다 ---
const PENDING_MS = 1500
const FINISH_MS = 4000
let nextJobId = 1
const jobs = new Map() // id → { id, feature, snapshotId, fail, startedAt }
const jobsByKey = new Map() // Idempotency-Key → id

// 챗봇 지난 대화를 새로고침 뒤에도 보려고 ASSISTANT 작업만 sessionStorage 에 둔다.
const ASSISTANT_JOBS_KEY = 'jobslab.mock.assistantJobs'

function restoreAssistantJobs() {
  try {
    for (const job of JSON.parse(sessionStorage.getItem(ASSISTANT_JOBS_KEY)) ?? []) {
      jobs.set(job.id, job)
      nextJobId = Math.max(nextJobId, job.id + 1)
    }
  } catch {
    // 저장소를 못 쓰면 이번 방문의 작업만 남는다.
  }
}
restoreAssistantJobs()

function saveAssistantJobs() {
  try {
    const mine = [...jobs.values()].filter((job) => job.feature === 'ASSISTANT')
    sessionStorage.setItem(ASSISTANT_JOBS_KEY, JSON.stringify(mine))
  } catch {
    // 저장소를 못 쓰면 메모리 값만 쓴다.
  }
}

function jobView(job) {
  if (job.cancelled) {
    const error = { code: 'AI_JOB_CANCELLED', message: '중단한 요청이에요.' }
    return { id: job.id, feature: job.feature, status: 'FAILED', error }
  }
  const elapsed = Date.now() - job.startedAt
  if (elapsed < PENDING_MS) return { id: job.id, feature: job.feature, status: 'PENDING' }
  if (elapsed < FINISH_MS) return { id: job.id, feature: job.feature, status: 'RUNNING' }
  if (job.fail) {
    return {
      id: job.id,
      feature: job.feature,
      status: 'FAILED',
      error: { code: job.failCode ?? 'AI_JOB_FAILED', message: '테스트용 실패 응답이에요.' },
    }
  }
  return {
    id: job.id,
    feature: job.feature,
    status: 'SUCCEEDED',
    // 직무 비교 화면의 "생성 시각" 줄과 챗봇의 읽음 신호를 볼 수 있게 완료 시각을 준다(서버는 모든 기능에서 준다)
    ...(['JOB_COMPARE', 'ASSISTANT'].includes(job.feature)
      ? { finishedAt: new Date(job.startedAt + FINISH_MS).toISOString() }
      : {}),
    // 브리핑은 분석별, 회고 코칭은 실험별 가짜 결과, 나머지는 공통 문구
    result:
      job.feature === 'BRIEFING'
        ? briefingResult(job.snapshotId)
        : job.feature === 'RETRO'
          ? retroCoachingResult(job.experimentId)
          : job.feature === 'POSTING_HELPER'
            ? postingHelperResult(job.postingId)
            : job.feature.startsWith('COVER_')
              ? coverLetterResult(job.feature, job.body)
              : job.feature === 'SKILL_TAG' && job.body.experienceId == null
                ? textSkillTagResult(job.body.experienceText, peekExperienceData())
                : job.feature === 'JOB_COMPARE'
                  ? jobCompareResult(job.pair)
                  : job.feature === 'ASSISTANT'
                    ? assistantResult(job.body.question)
                    : { summary: '테스트용 AI 결과입니다. (mock)' },
  }
}

// 저장한 자소서(12/23). 저장한 글이 없는 공고는 끝난 초안·첨삭 작업을 "AI 초안" 줄로 보여 준다. 새로고침하면 사라진다.
const seoulTime = (ms) => new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 19) // 서버처럼 시간대 표시 없는 서울 시각
const savedCovers = createSavedCoverStore({
  findPosting: (postingId) => {
    const found = handlePostingRequest({
      method: 'get',
      url: `/postings/${postingId}`,
      params: {},
      body: {},
      loggedIn: false,
    })
    return found?.status === 200 ? found.data : null
  },
  aiJobs: (userId) =>
    [...jobs.values()]
      .filter(
        (job) =>
          job.userId === userId &&
          ['COVER_DRAFT', 'COVER_REVIEW', 'COVER_REWRITE'].includes(job.feature),
      )
      .filter((job) => jobView(job).status === 'SUCCEEDED')
      .reverse()
      .map((job) => ({
        id: job.id,
        feature: job.feature,
        postingId: job.postingId,
        finishedAt: seoulTime(job.startedAt + FINISH_MS),
      })),
  now: () => seoulTime(Date.now()),
})

// --- 라우팅 ---
function respond(config, status, data) {
  const response = {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
    request: {},
  }
  if (status < 400) return response
  throw new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_REQUEST,
    config,
    null,
    response,
  )
}

function errorBody(code, message) {
  return { code, message, fieldErrors: [], requestId: 'mock' }
}

function handle(config) {
  const method = (config.method ?? 'get').toLowerCase()
  const url = (config.url ?? '').replace(/^\/api/, '').split('?')[0]
  const body =
    typeof config.data === 'string' && config.data ? JSON.parse(config.data) : (config.data ?? {})

  // 칸 아래 오류가 붙는 400 응답(서버 ApiException 의 fieldErrors)
  const fieldFailure = (status, code, field, message) => {
    const response = errorBody(code, message)
    response.fieldErrors = [{ field, reason: message }]
    return respond(config, status, response)
  }
  const expiredLink = () =>
    respond(
      config,
      400,
      errorBody(
        'INVALID_RESET_TOKEN',
        '링크가 만료됐거나 이미 사용됐어요. 비밀번호 찾기를 다시 해 주세요.',
      ),
    )

  // 이메일 인증·비밀번호(mock): 메일은 보내지 않고 인증 번호는 늘 123456, 토큰이 'expired' 면 만료된 링크로 본다.
  // 가입 번호 요청은 서버처럼 이미 쓰는 주소를 409 로 알린다. mock 은 이 두 주소를 이미 쓰는 주소로 본다(비밀번호 찾기는 알리지 않는다).
  if (
    method === 'post' &&
    url === '/auth/email/code' &&
    ['taken@example.com', 'mock-google@example.com'].includes(
      String(body.email ?? '')
        .trim()
        .toLowerCase(),
    )
  ) {
    return fieldFailure(409, 'LOGIN_ID_DUPLICATE', 'email', '이미 사용된 이메일이에요')
  }
  if (method === 'post' && (url === '/auth/email/code' || url === '/auth/password/forgot')) {
    return respond(config, 200, { cooldownSeconds: 60 })
  }
  if (method === 'post' && url === '/auth/email/verify') {
    if (body.code !== '123456')
      return fieldFailure(400, 'CODE_MISMATCH', 'code', '인증 번호가 맞지 않아요.')
    return respond(config, 204, null)
  }
  if (method === 'post' && url === '/auth/password/reset/check') {
    return body.token === 'expired' ? expiredLink() : respond(config, 204, null)
  }
  if (method === 'post' && url === '/auth/password/reset') {
    return body.token === 'expired' ? expiredLink() : respond(config, 204, null)
  }
  if (method === 'post' && url === '/users/me/password/check') {
    if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
    if (body.currentPassword === 'wrong')
      return fieldFailure(
        400,
        'CURRENT_PASSWORD_MISMATCH',
        'currentPassword',
        '현재 비밀번호가 맞지 않아요.',
      )
    return respond(config, 204, null)
  }
  if (method === 'put' && url === '/users/me/password') {
    if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
    if (body.currentPassword === 'wrong')
      return fieldFailure(
        400,
        'CURRENT_PASSWORD_MISMATCH',
        'currentPassword',
        '현재 비밀번호가 맞지 않아요.',
      )
    return respond(config, 204, null)
  }

  // 닉네임 중복(서버 AccountService.checkNickname): mock 은 운영자 닉네임과 탈퇴 표시 이름을 이미 쓰는 닉네임으로 본다.
  const nicknameTaken = (value, mine = '') => {
    const key = String(value ?? '')
      .trim()
      .toLowerCase()
    return key !== mine.trim().toLowerCase() && ['테스트운영자', '탈퇴한 사용자'].includes(key)
  }
  const nicknameDuplicate = () => {
    const response = errorBody('NICKNAME_DUPLICATE', '이미 사용 중인 닉네임이에요.')
    response.fieldErrors = [{ field: 'nickname', reason: '이미 사용 중인 닉네임이에요.' }]
    return respond(config, 409, response)
  }

  if (method === 'post' && url === '/auth/nickname/check') {
    return respond(config, 200, { available: !nicknameTaken(body.nickname) })
  }

  // mock 로그인은 임의 계정을 받으므로 회원가입도 서버 저장 없이 성공 처리한다.
  if (method === 'post' && url === '/users') {
    if (nicknameTaken(body.nickname)) return nicknameDuplicate()
    // 인증해 두고 시간이 지난 경우를 확인하는 주소
    if (body.loginId === 'expired@example.com') {
      const response = errorBody('EMAIL_NOT_VERIFIED', '이메일 인증을 먼저 해 주세요.')
      response.fieldErrors = [{ field: 'loginId', reason: '이메일 인증을 먼저 해 주세요.' }]
      return respond(config, 400, response)
    }
    return respond(config, 201, {
      id: 2,
      loginId: body.loginId,
      nickname: body.nickname,
      role: 'USER',
    })
  }

  if (method === 'post' && url === '/auth/login') {
    if (!body.loginId || !body.password) {
      const response = errorBody('VALIDATION_ERROR', '아이디와 비밀번호를 입력해 주세요.')
      response.fieldErrors = [
        ...(!body.loginId ? [{ field: 'loginId', reason: '필수값' }] : []),
        ...(!body.password ? [{ field: 'password', reason: '필수값' }] : []),
      ]
      return respond(config, 400, response)
    }
    // 서버처럼 같은 아이디로 10번 실패하면 막는다. 서버는 10분 뒤에 풀리고 mock 은 새로고침하면 풀린다.
    const loginKey = String(body.loginId).trim().toLowerCase()
    if ((loginFailures.get(loginKey) ?? 0) >= LOGIN_FAIL_LIMIT)
      return respond(
        config,
        429,
        errorBody('LOGIN_LIMIT', '로그인을 여러 번 실패했어요. 잠시 뒤에 다시 시도해 주세요.'),
      )
    // 로그인 실패 화면(S-01 · 로그인 실패)을 확인하려고 비밀번호가 'wrong' 이면 서버처럼 401 을 준다.
    if (body.password === 'wrong') {
      loginFailures.set(loginKey, (loginFailures.get(loginKey) ?? 0) + 1)
      return respond(
        config,
        401,
        errorBody('INVALID_CREDENTIALS', '아이디 또는 비밀번호가 맞지 않아요. 다시 입력해 주세요.'),
      )
    }
    const isAdmin = body.loginId === 'admin'
    writeSession({
      id: isAdmin ? 1 : 2,
      loginId: body.loginId,
      nickname: isAdmin ? '테스트운영자' : '테스트사용자',
      role: isAdmin ? 'ADMIN' : 'USER',
      onboardingSeen: false,
    })
    return respond(config, 200, sessionUser)
  }

  // 구글 로그인(12/21): mock 은 구글을 거치지 않으므로 "구글에서 막 돌아온 가입 대기"가 늘 있는 것으로 본다.
  // 아이디가 google_ 로 시작하는 mock 회원은 구글 가입 회원(비밀번호 없음)으로 본다.
  if (method === 'get' && url === '/auth/google/pending') {
    return respond(config, 200, { email: 'mock-google@example.com' })
  }
  if (method === 'post' && url === '/auth/google/signup') {
    const missing = [
      ...(body.agreeTerms === true
        ? []
        : [{ field: 'agreeTerms', reason: '이용약관에 동의해 주세요.' }]),
      ...(body.agreePrivacy === true
        ? []
        : [{ field: 'agreePrivacy', reason: '개인정보 수집·이용에 동의해 주세요.' }]),
    ]
    if (missing.length) {
      const response = errorBody('TERMS_NOT_AGREED', '필수 약관에 동의해 주세요.')
      response.fieldErrors = missing
      return respond(config, 400, response)
    }
    if (nicknameTaken(body.nickname)) return nicknameDuplicate()
    const user = { id: 3, loginId: 'google_mockuser', nickname: body.nickname, role: 'USER' }
    writeSession({ ...user, onboardingSeen: false })
    return respond(config, 201, { user, redirect: '/' })
  }

  if (method === 'post' && url === '/auth/logout') {
    writeSession(null)
    return respond(config, 204, null)
  }

  // /auth/me 는 공개 세션 확인용, /users/me 는 로그인 전용. 둘 다 같은 세션을 본다.
  if (method === 'get' && url === '/auth/me' && !sessionUser) return respond(config, 200, '')
  if (method === 'get' && (url === '/auth/me' || url === '/users/me')) {
    if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
    return respond(
      config,
      200,
      url === '/users/me'
        ? {
            ...sessionUser,
            jobRoleIds: mockRoles,
            loginType: String(sessionUser.loginId).startsWith('google_') ? 'GOOGLE' : 'PASSWORD',
            email: String(sessionUser.loginId).startsWith('google_')
              ? 'google-user@example.com'
              : String(sessionUser.loginId).includes('@')
                ? sessionUser.loginId
                : null,
          }
        : sessionUser,
    )
  }

  // 온보딩 봤음 표시(PUT /users/me/onboarding). 여러 번 불러도 같다.
  if (method === 'put' && url === '/users/me/onboarding') {
    if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
    writeSession({ ...sessionUser, onboardingSeen: true })
    return respond(config, 200, { onboardingSeen: true })
  }

  if (url === '/users/me/profile' || url === '/users/me/interest-roles' || url === '/users/me') {
    if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
    if (url === '/users/me/profile' && method === 'get') return respond(config, 200, mockProfile)
    if (url === '/users/me/profile' && method === 'put') {
      mockProfile = { ...body }
      return respond(config, 200, mockProfile)
    }
    if (url === '/users/me/interest-roles' && method === 'put') {
      mockRoles = body.jobRoleIds
      return respond(config, 200, { ...sessionUser, jobRoleIds: mockRoles })
    }
    if (url === '/users/me' && method === 'patch') {
      if (body.nickname != null && nicknameTaken(body.nickname, sessionUser.nickname))
        return nicknameDuplicate()
      // 서버처럼 앞뒤 공백을 지우고 저장한다
      writeSession({ ...sessionUser, nickname: body.nickname?.trim() ?? body.nickname })
      return respond(config, 200, { ...sessionUser, jobRoleIds: mockRoles })
    }
    if (url === '/users/me' && method === 'delete') {
      // 구글 가입 회원: mock 은 구글 재인증을 흉내 내지 않으므로 비밀번호 없이 오면 서버처럼 재인증을 요구한다
      if (String(sessionUser.loginId).startsWith('google_') && !body.password)
        return respond(
          config,
          400,
          errorBody('REAUTH_REQUIRED', '탈퇴하려면 구글 계정으로 한 번 더 확인해 주세요.'),
        )
      if (!body.password)
        return respond(config, 400, errorBody('INVALID_PASSWORD', '비밀번호를 입력해 주세요.'))
      writeSession(null)
      mockRoles = []
      mockProfile = {
        weeklyMinutes: null,
        exploreGoal: '',
        projectName: '',
        projectEndDate: null,
        currentRole: '',
      }
      return respond(config, 204, null)
    }
  }
  // 공개 프로필과 팔로우(W3-01): 모두 회원 전용. 409·404 규칙은 mock/followStore.js 가 서버처럼 돌려준다.
  const followResult = handleFollowRequest({
    method,
    url,
    params: config.params,
    user: sessionUser,
  })
  if (followResult) return respond(config, followResult.status, followResult.data)

  // 오늘 남은 AI 횟수. 하루 사용량은 직무 비교 한도 검사와 같은 값(jobs.size)을 쓴다.
  if (method === 'get' && url === '/ai-jobs/quota') {
    if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
    const unlimited = sessionUser.role === 'ADMIN' // 운영자는 한도가 없다
    return respond(config, 200, mockAiQuota(jobs.size, { unlimited }))
  }

  if (method === 'get' && url === '/assistant/config') {
    if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
    return respond(config, 200, assistantConfig())
  }

  if (method === 'get' && url === '/assistant/history') {
    if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
    const mine = [...jobs.values()].filter(
      (job) => job.feature === 'ASSISTANT' && job.userId === sessionUser.id,
    )
    return respond(config, 200, assistantHistory(mine.map(jobView), config.params))
  }

  if (method === 'post' && url === '/ai-jobs') {
    const key = config.headers?.get?.('Idempotency-Key') ?? config.headers?.['Idempotency-Key']
    if (key && jobsByKey.has(key)) {
      const existing = jobs.get(jobsByKey.get(key))
      if (body.feature === 'JOB_COMPARE') {
        const rejected = checkJobCompareRequest({
          body,
          loggedIn: sessionUser !== null,
          existing,
        })
        if (rejected) return respond(config, rejected.status, rejected.data)
      }
      return respond(config, 202, jobView(existing))
    }
    // 백엔드(AiJobService)처럼 실험 제안은 직무가 필수다.
    if (body.feature === 'EXPERIMENT' && !body.jobRoleId) {
      return respond(
        config,
        400,
        errorBody('JOB_ROLE_REQUIRED', '실험할 직무(jobRoleId)를 골라 주세요.'),
      )
    }
    if (body.feature === 'POSTING_HELPER') {
      if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
      if (!body.postingId) {
        return respond(
          config,
          400,
          errorBody('POSTING_REQUIRED', '도우미를 쓸 공고(postingId)를 골라 주세요.'),
        )
      }
      const rejected = checkHelperPosting(body.postingId)
      if (rejected) return respond(config, rejected.status, rejected.data)
    }
    if (body.feature?.startsWith('COVER_')) {
      if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
      const rejected = checkCoverRequest(body)
      if (rejected) return respond(config, rejected.status, rejected.data)
    }
    if (body.feature === 'ASSISTANT') {
      if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
      const rejected = checkAssistantRequest(body)
      if (rejected)
        return respond(config, rejected.status, errorBody(rejected.code, rejected.message))
    }
    if (body.feature === 'SKILL_TAG') {
      if (!sessionUser) return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
      const rejected = checkSkillTagRequest(
        body.experienceId,
        peekExperienceData(),
        body.experienceText,
      )
      if (rejected) return respond(config, rejected.status, rejected.data)
    }
    // 직무 비교(D4)는 회원 전용이고 직무 쌍·근거·하루 한도(모든 AI 작업이 함께 센다)를 서버처럼 먼저 검사한다.
    let compareFailCode = null
    if (body.feature === 'JOB_COMPARE') {
      const rejected = checkJobCompareRequest({
        body,
        loggedIn: sessionUser !== null,
        usedToday: jobs.size,
        unlimited: sessionUser?.role === 'ADMIN',
      })
      if (rejected) return respond(config, rejected.status, rejected.data)
      compareFailCode = registerCompareJob(jobComparePair(body))
    }
    const job = {
      id: nextJobId++,
      userId: sessionUser?.id ?? null,
      body,
      feature: body.feature,
      postingId: body.postingId ?? null,
      snapshotId: body.snapshotId ?? null,
      fail: body.fail === true || compareFailCode !== null,
      failCode: compareFailCode,
      pair: body.feature === 'JOB_COMPARE' ? jobComparePair(body) : null,
      experimentId: body.experimentId ?? null,
      startedAt: Date.now(),
    }
    jobs.set(job.id, job)
    if (job.feature === 'ASSISTANT') saveAssistantJobs()
    // 실험 제안 작업이면 이 작업의 제안 목록을 함께 만들어 둔다(GET /experiment-proposals?aiJobId=).
    if (job.feature === 'EXPERIMENT') registerProposalJob(job.id, body.jobRoleId)
    // 역량 추천 작업이면 이 작업의 추천(GET /experiences/{id}/skill-tags)을 함께 만들어 둔다.
    if (job.feature === 'SKILL_TAG')
      registerSkillTagJob(job.id, body.experienceId, peekExperienceData())
    if (key) jobsByKey.set(key, job.id)
    return respond(config, 202, jobView(job))
  }

  // 분석에서 받은 AI 브리핑 다시 보기: 요청한 작업이 있으면 200, 없으면 204, 내 분석이 아니면 404
  const briefingMatch = method === 'get' && url.match(/^\/analyses\/(\d+)\/briefing$/)
  if (briefingMatch) {
    if (sessionUser === null)
      return respond(config, 401, errorBody('UNAUTHORIZED', '로그인이 필요해요.'))
    const snapshotId = Number(briefingMatch[1])
    const analysis = handleAnalysisRequest({
      method,
      url: `/analyses/${snapshotId}`,
      body: {},
      loggedIn: true,
    })
    if (analysis?.status !== 200) {
      return respond(config, 404, errorBody('ANALYSIS_NOT_FOUND', '분석을 찾을 수 없어요.'))
    }
    const job = latestBriefingJob(jobs.values(), snapshotId)
    if (!job) return respond(config, 204, '')
    const view = jobView(job)
    noteMockJobFinished(job, view)
    return respond(config, 200, view)
  }

  const jobMatch = url.match(/^\/ai-jobs\/(\d+)(\/retry|\/seen|\/cancel)?$/)
  if (jobMatch) {
    const job = jobs.get(Number(jobMatch[1]))
    if (!job) return respond(config, 404, errorBody('AI_JOB_NOT_FOUND', '작업을 찾을 수 없어요.'))
    if (method === 'get' && !jobMatch[2]) {
      const view = jobView(job)
      noteMockJobFinished(job, view)
      return respond(config, 200, view)
    }
    if (method === 'post' && jobMatch[2] === '/seen') {
      markMockJobSeen(job.id)
      return respond(config, 204, null)
    }
    if (method === 'post' && jobMatch[2] === '/cancel') {
      // 이미 끝난 작업은 그대로 두고, 성공했으면 그 알림만 읽음으로 한다(실패 알림은 남긴다). 중단한 작업은 알림을 만들지 않는다.
      const { status } = jobView(job)
      if (['PENDING', 'RUNNING'].includes(status)) {
        job.cancelled = true
        saveAssistantJobs() // 새로고침해도 중단한 상태로 남게
      } else if (status === 'SUCCEEDED') markMockJobSeen(job.id)
      return respond(config, 200, jobView(job))
    }
    if (method === 'post' && jobMatch[2]) {
      // 끝나지 않았거나 성공한 작업은 다시 시도할 수 없다(서버와 같다)
      if (jobView(job).status !== 'FAILED')
        return respond(
          config,
          409,
          errorBody('AI_JOB_NOT_RETRYABLE', '실패한 작업만 다시 시도할 수 있어요.'),
        )
      job.cancelled = false
      // 다시 시도하면 이번에는 성공하게 둔다.
      job.fail = false
      job.startedAt = Date.now()
      saveAssistantJobs()
      return respond(config, 202, jobView(job))
    }
  }

  // 경험의 AI 역량 추천 조회·수락·거절(B1)
  const skillTagResult = handleSkillTagRequest({
    method,
    url,
    body,
    loggedIn: sessionUser !== null,
    data: peekExperienceData(),
  })
  if (skillTagResult) return respond(config, skillTagResult.status, skillTagResult.data)

  // 경험 기록(F1301~F1304)과 역량 선택지
  const experienceResult = handleExperienceRequest({
    method,
    url,
    params: config.params,
    body,
    loggedIn: sessionUser !== null,
  })
  if (experienceResult) return respond(config, experienceResult.status, experienceResult.data)

  // 직무 4종(JL02): 목록·상세는 공개, 기준선만 회원 전용
  const jobRoleResult = handleJobRoleRequest({
    method,
    url,
    params: config.params,
    loggedIn: sessionUser !== null,
  })
  if (jobRoleResult) return respond(config, jobRoleResult.status, jobRoleResult.data)

  // 알림(2.15): 회원 전용
  const notificationResult = handleNotificationRequest({
    method,
    url,
    params: config.params,
    loggedIn: sessionUser !== null,
  })
  if (notificationResult) return respond(config, notificationResult.status, notificationResult.data)

  // 홈(JL12): 경험·실험·스크랩 mock 의 값을 모아 만든다. 회원 전용
  const homeResult = handleHomeRequest({
    method,
    url,
    loggedIn: sessionUser !== null,
    userId: sessionUser?.id,
  })
  if (homeResult) return respond(config, homeResult.status, homeResult.data)

  // 직무 분석(F1305, JL07)과 근거 목록
  const analysisResult = handleAnalysisRequest({
    method,
    url,
    params: config.params,
    body,
    idempotencyKey: config.headers?.get?.('Idempotency-Key') ?? config.headers?.['Idempotency-Key'],
    loggedIn: sessionUser !== null,
  })
  if (analysisResult) return respond(config, analysisResult.status, analysisResult.data)

  // 분석 전후 비교(JL10)
  const compareResult = handleCompareRequest({
    method,
    url,
    params: config.params,
    loggedIn: sessionUser !== null,
  })
  if (compareResult) return respond(config, compareResult.status, compareResult.data)

  // 실험(JL08): AI 제안 목록·수락, 실험 CRUD, 상태 변경
  const experimentResult = handleExperimentRequest({
    method,
    url,
    params: config.params,
    body,
    loggedIn: sessionUser !== null,
  })
  if (experimentResult) return respond(config, experimentResult.status, experimentResult.data)

  // 경험 공백 분석(JL06): 회원 전용
  const gapResult = handleGapRequest({
    method,
    url,
    params: config.params,
    loggedIn: sessionUser !== null,
  })
  if (gapResult) return respond(config, gapResult.status, gapResult.data)

  // 실시간 공공기관 공고의 목록·상세·관심 저장과 합친 관심 목록. 공고 mock 보다 먼저 본다(관심 표시를 붙인다).
  const liveResult = handleLivePostingRequest({
    method,
    url,
    params: config.params,
    body,
    loggedIn: sessionUser !== null,
    userId: sessionUser?.id,
  })
  if (liveResult) return respond(config, liveResult.status, liveResult.data)

  // 공고(JL03·JL04): 등록 공고·실시간 공고·기술 검색은 공개, 추천순·내 공백 역량·스크랩은 회원 전용
  const postingResult = handlePostingRequest({
    method,
    url,
    params: config.params,
    body,
    loggedIn: sessionUser !== null,
    userId: sessionUser?.id,
  })
  if (postingResult) return respond(config, postingResult.status, postingResult.data)

  // 운영자 화면(A-01·A-02·A-04): 공고 관리·추출 검수·회원 권한. 운영자 전용
  const adminResult = handleAdminRequest({
    method,
    url,
    params: config.params,
    body,
    loggedIn: sessionUser !== null,
    isAdmin: sessionUser?.role === 'ADMIN',
  })
  if (adminResult) return respond(config, adminResult.status, adminResult.data)

  // 챌린지(F1312·F1313): 목록·상세, 참여·취소, 인증·인증 취소. 회원 전용
  const challengeResult = handleChallengeRequest({
    method,
    url,
    params: config.params,
    body,
    loggedIn: sessionUser !== null,
  })
  if (challengeResult) {
    const answer = () => respond(config, challengeResult.status, challengeResult.data)
    const { delayMs } = challengeResult
    return delayMs ? new Promise((resolve) => setTimeout(resolve, delayMs)).then(answer) : answer()
  }

  // 팀 초대·작업 피드백(JL11): 모두 회원 전용. 404·409·403 규칙은 mock/teamStore.js 가 서버처럼 돌려준다
  const teamResult = handleTeamRequest({
    method,
    url,
    params: config.params,
    body,
    user: sessionUser,
  })
  if (teamResult) return respond(config, teamResult.status, teamResult.data)

  // 멘토 읽기 전용 공유(JL15): 만들기·목록·회수·다시 만들기는 회원 전용, 공개 조회(GET /shared/{token})는 로그인 없이도 응답한다
  const shareResult = handleShareRequest({
    method,
    url,
    params: config.params,
    body,
    user: sessionUser,
  })
  if (shareResult) return respond(config, shareResult.status, shareResult.data)

  // 경험 기록의 GitHub 근거 링크(JL16a): 모두 회원 전용. 404·409·400 규칙은 mock/githubLinkStore.js 가 서버처럼 돌려준다
  const githubLinkResult = handleGithubLinkRequest({
    method,
    url,
    body,
    user: sessionUser,
  })
  if (githubLinkResult) return respond(config, githubLinkResult.status, githubLinkResult.data)

  // GitHub 계정 연결(JL16b): 상태·시작·해제. 모두 회원 전용이고 실제 GitHub 로 가지 않는다. 규칙은 mock/githubConnectionStore.js 가 서버처럼 돌려준다
  const githubConnectionResult = handleGithubConnectionRequest({ method, url, user: sessionUser })
  if (githubConnectionResult)
    return respond(config, githubConnectionResult.status, githubConnectionResult.data)

  // 지원 상태(JL19): 공고 하나의 내 지원 상태(GET·PUT·DELETE /postings/{id}/application)와 내 지원 현황(GET /applications). 모두 회원 전용.
  // 401·404·400 규칙은 mock/applicationStore.js 가 서버처럼 돌려준다
  const applicationResult = handleApplicationRequest({
    method,
    url,
    params: config.params,
    body,
    user: sessionUser,
  })
  if (applicationResult) return respond(config, applicationResult.status, applicationResult.data)

  const savedCoverResult = savedCovers.handle({
    method,
    url,
    body,
    userId: sessionUser?.id ?? null,
  })
  if (savedCoverResult) return respond(config, savedCoverResult.status, savedCoverResult.data)

  // 내 일정(JL20): 날짜 범위 목록(GET /schedules?from=&to=)·만들기·바꾸기·지우기. 모두 회원 전용.
  // 401·404·400·409 규칙은 mock/scheduleStore.js 가 서버처럼 돌려준다
  const scheduleResult = handleScheduleRequest({
    method,
    url,
    params: config.params,
    body,
    user: sessionUser,
  })
  if (scheduleResult) return respond(config, scheduleResult.status, scheduleResult.data)

  // 게시판·댓글(F1314·F1315): 목록·상세·댓글 목록은 공개, 쓰기는 회원
  const postResult = handlePostRequest({
    method,
    url,
    params: config.params,
    body,
    user: sessionUser,
  })
  if (postResult) return respond(config, postResult.status, postResult.data)

  return respond(
    config,
    404,
    errorBody('MOCK_NOT_IMPLEMENTED', `mock 에 없는 요청이에요: ${method.toUpperCase()} ${url}`),
  )
}

export function mockAdapter(config) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        resolve(handle(config))
      } catch (error) {
        reject(error)
      }
    }, LATENCY_MS)
  })
}
