// W3-01 팔로우 mock 의 서버 규칙 (백엔드 FollowController·UserController.publicProfile 을 그대로 따른다).
// 화면·http 코드를 불러오지 않는 순수 모듈이라 node 테스트(tests/follow-mock.test.mjs)가 직접 규칙을 확인한다.
// 데이터는 메모리에만 있고 모두 가짜 값이다.
//
// 규칙: 나 자신 팔로우 409 SELF_FOLLOW · 이미 팔로우 409 ALREADY_FOLLOWING · 없는(탈퇴한) 회원 404 USER_NOT_FOUND ·
// 취소는 이미 취소돼 있어도 204 · 목록은 최근 팔로우 순, size 1~50 밖이면 400 INVALID_PAGE.

const reply = (status, data = null) => ({ status, data })
const error = (status, code, message) =>
  reply(status, { code, message, fieldErrors: [], requestId: 'mock' })
const notFound = () => error(404, 'USER_NOT_FOUND', '회원을 찾을 수 없어요.')

/**
 * @param {object} options
 * @param {Record<number, {nickname: string, mentor?: boolean, interestRoles?: string[], activities?: object[]}>} options.users 활성 회원
 * @param {Array<[number, number]>} [options.seeds] [팔로우하는 사람, 팔로우받는 사람]
 */
export function createFollowStore({ users, seeds = [] }) {
  // 최근 팔로우가 뒤에 오도록 배열로 둔다.
  const edges = seeds.map(([follower, followee]) => ({ follower, followee }))
  const has = (follower, followee) =>
    edges.some((e) => e.follower === follower && e.followee === followee)
  const count = (key, id) => edges.filter((e) => e[key] === id).length
  const active = (id) => Object.hasOwn(users, id)

  function status(me, id) {
    return {
      userId: id,
      following: has(me, id),
      followerCount: count('followee', id),
      followingCount: count('follower', id),
    }
  }

  return {
    /** GET /users/{id} */
    profile(me, id) {
      if (!active(id)) return notFound()
      const { nickname, activities = [], mentor = false, interestRoles = [] } = users[id]
      return reply(200, {
        id,
        nickname,
        me: me === id,
        ...status(me, id),
        mentor,
        interestRoles,
        activities,
      })
    },
    /** POST /users/{id}/follow */
    follow(me, id) {
      if (me === id) return error(409, 'SELF_FOLLOW', '나 자신은 팔로우할 수 없어요.')
      if (!active(id)) return notFound()
      if (has(me, id)) return error(409, 'ALREADY_FOLLOWING', '이미 팔로우하고 있어요.')
      edges.push({ follower: me, followee: id })
      return reply(201, status(me, id))
    },
    /** DELETE /users/{id}/follow — 이미 취소돼 있어도 204 */
    unfollow(me, id) {
      if (me === id) return error(409, 'SELF_FOLLOW', '나 자신은 팔로우할 수 없어요.')
      if (!active(id)) return notFound()
      const index = edges.findIndex((e) => e.follower === me && e.followee === id)
      if (index >= 0) edges.splice(index, 1)
      return reply(204)
    },
    /** GET /users/{id}/followers · /followings */
    list(kind, id, { page = 0, size = 20 } = {}) {
      if (!Number.isInteger(page) || !Number.isInteger(size) || page < 0 || size < 1 || size > 50)
        return error(400, 'INVALID_PAGE', '페이지를 확인해 주세요.')
      if (!active(id)) return notFound()
      const [owner, other] =
        kind === 'followers' ? ['followee', 'follower'] : ['follower', 'followee']
      const rows = edges
        .filter((e) => e[owner] === id && active(e[other]))
        .reverse()
        .map((e) => ({
          id: e[other],
          nickname: users[e[other]].nickname,
          followedAt: '2026-12-05T10:00:00',
        }))
      return reply(200, {
        content: rows.slice(page * size, page * size + size),
        page,
        size,
        totalElements: rows.length,
      })
    },
  }
}
