// JL16b S-33 GitHub 연결 화면의 "겹친 요청" 규칙 (순수 함수만 둔다. Vue 도, 네트워크 코드도 없다).
// 상태 불러오기·연결 시작·연결 해제를 한곳에 모아 node 테스트(tests/github-connection-flows.test.mjs)로 직접 확인한다.
// 문구·주소 판단은 githubConnectionRules.ts 에 있다.
// state 는 화면이 reactive() 로 감싼 객체이거나 테스트의 평범한 객체다. 함수는 항상 넘겨받은 state 를 통해서만 바꾼다.
import { githubConnectionErrorMessage, navigationTarget } from './githubConnectionRules.ts'
import type {
  GithubConnection,
  GithubConnectionState,
  GithubError,
  GithubNavigationTarget,
} from '@/types/github'

/** 화면은 toApiError 를 넘긴다. 안 넘기면(테스트) 던져진 객체를 그대로 오류 값으로 쓴다. */
type ToError = (error: unknown) => GithubError

const asIs: ToError = (error) => (typeof error === 'object' && error !== null ? error : {})

/**
 * seq 는 번호표다. 불러올 때마다, 그리고 해제가 성공할 때마다 올라가고, 불러오기 응답은 보낼 때의 번호와 같을 때만 반영한다.
 * 그래서 해제 직전에 보낸 늦은 상태 응답이 방금 해제한 결과를 "연결됨"으로 되돌리지 못한다.
 * connection 은 { configured, connected, login, connectedAt }(githubConnectionRules.normalizeConnection) 이고 불러오기 전에는 null 이다.
 * starting 은 연결 시작 요청을 보내 승인 화면으로 이동하는 중, disconnecting 은 해제 중이다. 둘 다 한 번에 하나만 한다.
 */
export function emptyConnectionState(): GithubConnectionState {
  return {
    seq: 0,
    loading: true,
    loadError: null,
    connection: null,
    starting: false,
    disconnecting: false,
    actionError: '',
  }
}

const busy = (state: GithubConnectionState): boolean => state.starting || state.disconnecting

/**
 * 연결 상태를 불러온다. fetchStatus() 는 정리된 연결 객체를 돌려주고 toError(e) 는 화면에 둘 오류 값을 만든다.
 * quiet 이면 스피너를 켜지 않고 지금 화면을 둔 채 바꾼다(승인 결과를 받은 뒤 조용히 맞출 때). 실패해도 지금 화면을 지우지 않는다.
 * quiet 가 아닌 불러오기는 시작·해제가 진행 중일 때 시작하지 않는다.
 */
export async function runLoadConnection(
  state: GithubConnectionState,
  fetchStatus: () => Promise<GithubConnection>,
  toError: ToError = asIs,
  { quiet = false }: { quiet?: boolean } = {},
): Promise<void> {
  if (!quiet && busy(state)) return
  const mySeq = ++state.seq
  if (!quiet) {
    state.loading = true
    state.loadError = null
  }
  try {
    const connection = await fetchStatus()
    if (mySeq !== state.seq) return
    state.connection = connection
    if (quiet) state.loadError = null
  } catch (e) {
    if (mySeq !== state.seq) return
    if (!quiet) {
      state.loadError = toError(e)
      state.connection = null
    }
  } finally {
    if (!quiet && mySeq === state.seq) state.loading = false
  }
}

/** 연결 시작 버튼을 누를 수 있는가: 상태를 받았고, 서버에 키가 있고, 연결돼 있지 않고, 다른 동작이 없을 때. */
export function canStartConnection(state: GithubConnectionState): boolean {
  const c = state.connection
  return Boolean(c && c.configured && !c.connected) && !state.loading && !busy(state)
}

/**
 * 연결을 시작한다. start() 는 승인 화면 주소(문자열)를 돌려주고 navigate({ type, to }) 가 이동한다(화면 전환 또는 브라우저 이동).
 * 이동하면 이 화면을 떠나므로 starting 은 켠 채로 둔다(버튼을 다시 누르지 못하게). 이동할 수 없는 주소·실패면 starting 을 끄고 actionError 에 문구를 둔다.
 * 서버가 키 없음(GITHUB_NOT_CONFIGURED)이라고 하면 버튼을 막도록 configured 를 false 로, 이미 연결됨(GITHUB_ALREADY_CONNECTED)이면
 * 우리 상태가 낡은 것이므로 reload() 로 다시 받는다. 이동했으면 true.
 */
export async function runStartConnection(
  state: GithubConnectionState,
  {
    start,
    navigate,
    toError = asIs,
    reload = () => {},
  }: {
    start: () => Promise<string>
    navigate: (target: GithubNavigationTarget) => unknown
    toError?: ToError
    reload?: () => void
  },
): Promise<boolean> {
  if (!canStartConnection(state)) return false
  state.starting = true
  state.actionError = ''
  try {
    const target = navigationTarget(await start())
    if (!target) {
      state.starting = false
      state.actionError = githubConnectionErrorMessage({})
      return false
    }
    // 같은 사이트 경로(mock)는 이 화면이 곧 다시 열리므로 starting 을 풀고, 브라우저 이동은 페이지를 떠나므로 켜 둔다.
    if (target.type === 'route') state.starting = false
    await navigate(target)
    return true
  } catch (e) {
    state.starting = false
    const error = toError(e)
    state.actionError = githubConnectionErrorMessage(error)
    if (error?.code === 'GITHUB_NOT_CONFIGURED' && state.connection)
      state.connection = { ...state.connection, configured: false }
    if (error?.code === 'GITHUB_ALREADY_CONNECTED') reload()
    return false
  }
}

/**
 * 연결을 푼다. send() 는 DELETE 를 보낸다(연결이 없어도 204 라서 성공이다). 성공하면 번호표를 올려 늦은 상태 응답을 버리고
 * connection 을 "연결 안 됨"으로 바꾼 뒤 true(화면이 확인창을 닫는다). 실패하면 actionError 에 문구를 두고 false(확인창을 열어 둔다).
 */
export async function runDisconnect(
  state: GithubConnectionState,
  { send, toError = asIs }: { send: () => Promise<void>; toError?: ToError },
): Promise<boolean> {
  if (state.loading || busy(state)) return false
  state.disconnecting = true
  state.actionError = ''
  try {
    await send()
    state.seq += 1
    state.connection = {
      ...(state.connection ?? { configured: false }),
      connected: false,
      login: '',
      connectedAt: '',
    }
    return true
  } catch (e) {
    state.actionError = githubConnectionErrorMessage(toError(e))
    return false
  } finally {
    state.disconnecting = false
  }
}
