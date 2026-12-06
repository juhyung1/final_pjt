// JL16b GitHub 계정 연결의 mock 서버 규칙 (백엔드 GithubConnectionController·GithubOAuthService 를 따른다).
// 화면·http 코드를 불러오지 않는 순수 모듈이라 node 테스트(tests/github-connection-mock.test.mjs)가 직접 규칙을 확인한다.
// 실제 GitHub 로 가지 않는다. 데이터는 메모리에만 있고(새로고침하면 사라진다) 모두 가짜 값이다.
//
// 서버와 같은 규칙: 모두 로그인 필요(401) · 상태는 { configured, connected, login?, connectedAt? } · 연결 시작은 이미 연결돼 있으면 409 GITHUB_ALREADY_CONNECTED ·
// 해제는 연결이 없어도 204 · 회원마다 따로 가진다.
// 서버와 다른 점(불가피): 실제로는 GitHub 승인 뒤 콜백에서 연결되지만, 여기서는 시작할 때 바로 모의 계정(mock-user)으로 연결하고
// 승인을 마친 것처럼 `/github?result=connected` 를 돌려준다. 화면은 같은 주소 규칙(같은 사이트 경로는 화면 전환)으로 이동한다.
// configured 는 늘 true 다(키가 없는 서버 화면은 백엔드 테스트가 본다).

export const MOCK_GITHUB_LOGIN = 'mock-user'

const reply = (status, data = null) => ({ status, data })
const error = (status, code, message) =>
  reply(status, { code, message, fieldErrors: [], requestId: 'mock' })

/** @param {{ now?: () => Date }} [options] now 는 테스트가 연결 시각을 고정할 때 쓴다 */
export function createGithubConnectionStore({ now = () => new Date() } = {}) {
  const connections = new Map() // userId → { login, connectedAt }

  // 서버가 주는 LocalDateTime 처럼 "yyyy-MM-ddTHH:mm:ss"(시간대 없음)로 만든다.
  const stamp = () => {
    const d = now()
    const p = (n) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
  }

  function status(userId) {
    const mine = connections.get(userId)
    return reply(
      200,
      mine
        ? { configured: true, connected: true, login: mine.login, connectedAt: mine.connectedAt }
        : { configured: true, connected: false },
    )
  }

  function start(userId) {
    if (connections.has(userId)) {
      return error(
        409,
        'GITHUB_ALREADY_CONNECTED',
        '이미 GitHub 계정이 연결돼 있어요. 다른 계정으로 바꾸려면 먼저 연결을 해제해 주세요.',
      )
    }
    connections.set(userId, { login: MOCK_GITHUB_LOGIN, connectedAt: stamp() })
    return reply(200, { authorizeUrl: '/github?result=connected' })
  }

  function disconnect(userId) {
    connections.delete(userId)
    return reply(204)
  }

  /** 맞는 요청이 없으면 null. 맞으면 { status, data }. */
  function handle({ method, url, userId }) {
    const target =
      url === '/github/connection'
        ? 'connection'
        : url === '/github/connection/start'
          ? 'start'
          : null
    if (!target) return null
    const allowed = target === 'start' ? method === 'post' : method === 'get' || method === 'delete'
    if (!allowed) return null
    if (userId === null || userId === undefined)
      return error(401, 'UNAUTHORIZED', '로그인이 필요해요.')
    if (target === 'start') return start(userId)
    return method === 'get' ? status(userId) : disconnect(userId)
  }

  return { handle }
}
