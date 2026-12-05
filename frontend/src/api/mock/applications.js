// 지원 상태(JL19)의 mock 응답. adapter.js 가 불러 쓴다. 모두 가짜 값이다.
// 규칙(401·404·400 과 응답 모양)은 순수 모듈 applicationStore.js 에 있고, 여기서는 공고 mock 의 공고와 이어 준다.
//
// 처음 상태: 지원 상태가 없다. S-20 공고 상세의 "내 공고 관리"에서 저장하면 S-21 "지원 현황" 탭에 나온다. 공고 mock 에 없는 번호는 404 다.
// 새로고침하면 사라진다.
import { todayText } from '../postings'
import { handlePostingRequest } from './postings'
import { createApplicationStore } from './applicationStore'

function pad(n) {
  return String(n).padStart(2, '0')
}

const store = createApplicationStore({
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
  today: () => todayText(),
  now: () => {
    const now = new Date()
    return `${todayText(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
  },
})

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: object, body: object, user: {id: number}|null }} req
 */
export function handleApplicationRequest({ method, url, params, body, user }) {
  return store.handle({ method, url, params, body, userId: user?.id ?? null })
}
