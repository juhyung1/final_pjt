// 내 일정(JL20)의 mock 응답. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 규칙(401·404·400·409 와 응답 모양)은 순수 모듈 scheduleStore.js 에 있고, 여기서는 공고 mock 의 공고와 이어 준다.
//
// 처음 상태: 일정이 없다. S-34 에서 만들면 그 달 목록에 나온다. 공고 mock 에 없는 번호로 연결하면 404 다. 새로고침하면 사라진다.
import { handlePostingRequest } from './postings'
import { createScheduleStore } from './scheduleStore'
import { findLiveScrap } from './liveData'
import { hasLiveApplication } from './applications'

const store = createScheduleStore({
  // 공고 mock 의 상세 응답(GET /postings/{id})을 그대로 쓴다. 없는 공고는 404 라 null.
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
  ownsLivePosting: (userId, livePostingId) =>
    !!findLiveScrap(userId, livePostingId) || hasLiveApplication(userId, livePostingId),
})

/** 실시간 공공기관 공고 관심 저장(liveScraps.js)이 마감 일정을 넣고 뺀다. */
export const addLiveDeadlineSchedule = (userId, deadline) => store.addLiveDeadline(userId, deadline)
export const removeLiveDeadlineSchedule = (userId, livePostingId) =>
  store.removeLiveDeadline(userId, livePostingId)

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: object, body: object, user: {id: number}|null }} req
 */
export function handleScheduleRequest({ method, url, params, body, user }) {
  return store.handle({ method, url, params, body, userId: user?.id ?? null })
}
