// 홈(JL12)의 mock 응답: GET /home. adapter.js 가 불러 쓴다.
// 따로 가짜 값을 두지 않고 경험·실험·공고 mock 이 지금 가진 값을 모아 만든다. 그래서 다른 화면에서 고친 내용이 홈에 그대로 보인다.
// 응답 모양은 백엔드 HomeResponse 와 같고 api/home.js 가 읽는다.
import { peekExperienceData, handleExperienceRequest } from './experiences'
import { handleExperimentRequest } from './experiments'
import { handlePostingRequest } from './postings'

function unauthorized() {
  return {
    status: 401,
    data: {
      code: 'UNAUTHORIZED',
      message: '로그인이 필요해요.',
      fieldErrors: [],
      requestId: 'mock',
    },
  }
}

const rows = (result) => result?.data?.content ?? []

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, loggedIn: boolean, userId?: number }} req
 */
export function handleHomeRequest({ method, url, loggedIn, userId }) {
  if (method !== 'get' || url !== '/home') return null
  if (!loggedIn) return unauthorized()

  const experienceRequest = { method: 'get', params: {}, body: {}, loggedIn: true }
  const recent = rows(
    handleExperienceRequest({ ...experienceRequest, url: '/experiences', params: { size: 3 } }),
  )

  const experimentRequest = { method: 'get', url: '/experiments', body: {}, loggedIn: true }
  const listExperiments = (status) =>
    rows(handleExperimentRequest({ ...experimentRequest, params: { status, size: 50 } }))
  const inProgress = listExperiments('IN_PROGRESS')
  // 진행 중 영역에는 아직 시작하지 않은 계획 실험도 함께 둔다(상태 배지로 구분한다). 최신 실험이 먼저다.
  const ongoing = [...listExperiments('PLANNED'), ...inProgress].sort((a, b) => b.id - a.id)

  const saved = rows(
    handlePostingRequest({
      method: 'get',
      url: '/scraps',
      params: { size: 3 },
      body: {},
      loggedIn: true,
      userId,
    }),
  )

  // 안내 문구: 기록이 하나도 없으면 첫 경험, 있으면 체크인이 없는 가장 최근 기록의 체크인.
  const { experiences, checkins } = peekExperienceData()
  const notices = []
  if (experiences.length === 0) {
    notices.push({ code: 'FIRST_EXPERIENCE' })
  } else {
    const needCheckin = [...experiences]
      .sort((a, b) => b.doneDate.localeCompare(a.doneDate) || b.id - a.id)
      .find((e) => !checkins.some((c) => c.experienceId === e.id))
    if (needCheckin) notices.push({ code: 'NEED_CHECKIN', experienceId: needCheckin.id })
  }

  return {
    status: 200,
    data: {
      notices,
      recentExperiences: recent.map(({ id, doneDate, type, task }) => ({
        id,
        doneDate,
        type,
        task,
      })),
      ongoingExperiments: ongoing,
      // 회고는 진행 중인 실험에만 쓸 수 있다(S-15).
      retroExperiments: inProgress,
      savedPostings: saved,
    },
  }
}
