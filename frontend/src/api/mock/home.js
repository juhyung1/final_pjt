// 홈(JL12)의 mock 응답: GET /home. adapter.js 가 불러 쓴다.
// 따로 가짜 값을 두지 않고 경험·실험·공고 mock 이 지금 가진 값을 모아 만든다. 그래서 다른 화면에서 고친 내용이 홈에 그대로 보인다.
// 응답 모양은 백엔드 HomeResponse 와 같고 api/home.ts 가 읽는다.
import { peekExperienceData, handleExperienceRequest } from './experiences'
import { handleExperimentRequest } from './experiments'
import { handleApplicationRequest } from './applications'
import { handleLivePostingRequest } from './liveScraps'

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

// 저장 공고에 내 공고 관리(지원 상태)의 상태·메모를 붙인다. 백엔드 HomeService 와 같다: 같은 공고의 지원 상태가 있을 때만 채우고,
// 없으면 둘 다 null 이다. 메모가 비어 있으면 applicationMemo 만 null 이다.
function withApplication(posting, userId) {
  // 실시간 공공기관 공고는 지원 상태가 없다.
  if (posting.livePostingId) return { ...posting, applicationStatus: null, applicationMemo: null }
  const found = handleApplicationRequest({
    method: 'get',
    url: `/postings/${posting.postingId ?? posting.id}/application`,
    params: {},
    body: {},
    user: userId === undefined ? null : { id: userId },
  })
  const application = found?.status === 200 ? found.data : null
  return {
    ...posting,
    applicationStatus: application?.status ?? null,
    applicationMemo: application?.memo?.trim() ? application.memo : null,
  }
}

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
  // 백엔드처럼 시작 전 칸에는 계획(PLANNED) 실험만 둔다. 진행 중 실험은 회고할 실험 칸에 간다. 최신 실험이 먼저다.
  const ongoing = listExperiments('PLANNED').sort((a, b) => b.id - a.id)

  const saved = rows(
    handleLivePostingRequest({
      method: 'get',
      url: '/saved-postings',
      params: { size: 3 },
      body: {},
      loggedIn: true,
      userId,
    }),
  )

  // 안내 문구: 기록이 하나도 없으면 첫 경험, 있으면 체크아웃이 없는 가장 최근 기록의 체크아웃.
  const { experiences, checkins } = peekExperienceData()
  const notices = []
  if (experiences.length === 0) {
    notices.push({ code: 'FIRST_EXPERIENCE' })
  } else {
    const needCheckin = [...experiences]
      .sort((a, b) => b.doneDate.localeCompare(a.doneDate) || b.id - a.id)
      .find((e) => !checkins.some((c) => c.experienceId === e.id))
    if (needCheckin) {
      notices.push({
        code: 'NEED_CHECKIN',
        experienceId: needCheckin.id,
        experienceTitle: needCheckin.title || needCheckin.task.slice(0, 100),
        experienceDate: needCheckin.doneDate,
      })
    }
  }

  // Figma S-05 가 보여 주는 값. 서버에는 아직 없는 필드라 mock 만 준다(홈 응답에 새 맞춤 공고·강점 작업·실험 단계 추가 필요).
  notices.unshift({
    code: 'NEW_MATCHED_POSTINGS',
    count: 2,
    items: ['백엔드 개발자 · 파인워크', 'QA 엔지니어 · 브릿지소프트'],
  })
  const seoulToday = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
  const withProgress = (list) =>
    list.map((item, index) =>
      index === 0
        ? {
            ...item,
            taskKind: '직접 구현',
            stepsDone: 2,
            stepsTotal: 4,
            nextAt: `${seoulToday}T19:30:00`,
          }
        : item,
    )

  return {
    status: 200,
    data: {
      strengthTags: experiences.length ? ['직접 구현', '결과 검증', '문제 해결'] : [],
      notices,
      recentExperiences: recent.map(({ id, doneDate, type, task }) => ({
        id,
        doneDate,
        type,
        task,
      })),
      ongoingExperiments: withProgress(ongoing),
      // 회고는 진행 중인 실험에만 쓸 수 있다(S-15).
      retroExperiments: withProgress(inProgress),
      savedPostings: saved.map((posting) => withApplication(posting, userId)),
    },
  }
}
