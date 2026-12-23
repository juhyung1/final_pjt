// W3-01 팔로우 mock 의 요청 연결. adapter.js 가 불러 쓴다. 규칙은 followStore.js 에 있다. 모두 회원 전용이다.
import { createFollowStore } from './followStore'

// 가짜 회원: 2 는 mock 로그인 회원(활동 글이 없다), 3~6 은 다른 회원.
const users = {
  1: { nickname: '테스트운영자' },
  2: { nickname: '테스트사용자' },
  3: {
    nickname: '민지',
    mentor: true,
    interestRoles: ['백엔드 개발자', 'DevOps 엔지니어'],
    activities: [
      {
        id: 1,
        title: 'API 계약 구현 실험해 보니',
        boardType: 'REVIEW',
        createdAt: '2026-12-11T10:00:00',
      },
      {
        id: 2,
        title: '백엔드 신입 포트폴리오 질문',
        boardType: 'MENTOR_QA',
        createdAt: '2026-12-08T10:00:00',
      },
      {
        id: 3,
        title: '부트캠프 마지막 주 회고',
        boardType: 'FREE',
        createdAt: '2026-12-02T10:00:00',
      },
    ],
  },
  4: { nickname: '지훈', interestRoles: ['프론트엔드 개발자'] },
  5: { nickname: '서연' },
  6: { nickname: '도윤' },
}

const store = createFollowStore({
  users,
  seeds: [
    [4, 3],
    [5, 3],
    [3, 4],
    [4, 5],
  ],
})

/**
 * 맞는 요청이 없으면 null. 맞으면 { status, data }.
 * @param {{ method: string, url: string, params?: Record<string, unknown>, user: {id: number}|null }} req
 */
export function handleFollowRequest({ method, url, params = {}, user }) {
  const match = /^\/users\/(\d+)(\/follow|\/followers|\/followings)?$/.exec(url)
  if (!match) return null
  const id = Number(match[1])
  const part = match[2]
  const known =
    (method === 'get' && (!part || part !== '/follow')) ||
    (part === '/follow' && (method === 'post' || method === 'delete'))
  if (!known) return null
  if (!user)
    return {
      status: 401,
      data: {
        code: 'UNAUTHORIZED',
        message: '로그인이 필요해요.',
        fieldErrors: [],
        requestId: 'mock',
      },
    }
  if (!part) return store.profile(user.id, id)
  if (part === '/follow')
    return method === 'post' ? store.follow(user.id, id) : store.unfollow(user.id, id)
  return store.list(part.slice(1), id, {
    page: Number(params.page ?? 0),
    size: Number(params.size ?? 20),
  })
}
