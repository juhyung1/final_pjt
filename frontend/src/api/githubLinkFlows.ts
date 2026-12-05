// JL16a S-08 "GitHub 근거" 카드의 "겹친 요청" 규칙 (순수 함수만 둔다. Vue 도, 네트워크 코드도 없다).
// 붙이기·떼기를 한 번에 하나만 보내고, 목록을 다시 받는 응답이 그 사이에 바뀐 목록을 덮어쓰지 않게 하는 번호표 검사를 한곳에 모아
// node 테스트(tests/github-link-flows.test.mjs)로 직접 확인한다. 서버 규칙·문구는 githubLinkRules.ts 에 있다.
// state 는 화면이 reactive() 로 감싼 객체이거나 테스트의 평범한 객체다. 함수는 항상 넘겨받은 state 를 통해서만 바꾼다.
import { githubLinkErrorMessage, precheckGithubUrl } from './githubLinkRules.ts'
import type { GithubError, GithubLink, GithubLinkState } from '@/types/github'

/** 화면은 toApiError 를 넘긴다. 안 넘기면(테스트) 던져진 객체를 그대로 오류 값으로 쓴다. */
type ToError = (error: unknown) => GithubError

const asIs: ToError = (error) => (typeof error === 'object' && error !== null ? error : {})

/** 서버가 붙이기를 거절했는데 우리 목록이 서버와 다르다는 뜻인 코드: 목록을 다시 받아 서버 기준으로 맞춘다. */
const OUT_OF_SYNC_CODES: string[] = ['ALREADY_LINKED', 'LINK_LIMIT']

/**
 * seq 는 목록 번호표다. 불러올 때마다, 그리고 붙이기·떼기가 성공할 때마다 올라가고, 응답은 보낼 때의 번호와 같을 때만 반영한다.
 * 그래서 늦게 온 옛 목록 응답이 방금 붙인(뗀) 결과를 되돌리지 못한다. adding·removingId 는 진행 중인 변경이다(한 번에 하나).
 */
export function emptyLinkState(): GithubLinkState {
  return {
    seq: 0,
    loading: true,
    loadError: null,
    items: [],
    adding: false,
    removingId: null,
    addError: '',
    removeError: '',
  }
}

const busy = (state: GithubLinkState): boolean => state.adding || state.removingId !== null

/**
 * 목록을 불러온다. fetchItems() 는 항목 배열을 돌려주고 toError(e) 는 화면에 둘 오류 값을 만든다.
 * quiet 이면 스피너(loading)를 켜지 않고 지금 목록을 둔 채 바꾼다(서버와 어긋난 것을 조용히 맞출 때). 실패해도 지금 목록을 지우지 않는다.
 * quiet 가 아닌 불러오기는 붙이기·떼기가 진행 중일 때 시작하지 않는다(그 응답이 변경 결과를 지우지 않게).
 */
export async function runLoadLinks(
  state: GithubLinkState,
  fetchItems: () => Promise<GithubLink[]>,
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
    const items = await fetchItems()
    if (mySeq !== state.seq) return
    state.items = items
    if (quiet) state.loadError = null
  } catch (e) {
    if (mySeq !== state.seq) return
    if (!quiet) {
      state.loadError = toError(e)
      state.items = []
    }
  } finally {
    if (!quiet && mySeq === state.seq) state.loading = false
  }
}

/**
 * 링크를 붙인다. 붙일 수 없는 주소·중복·가득 참은 서버에 묻기 전에 알려 준다(precheckGithubUrl). 보내는 값은 정규화한 주소다.
 * 성공하면 응답의 링크를 목록 끝에 더하고 true 를 돌려준다(화면이 입력칸을 비운다). 실패하면 addError 에 문구를 두고 false 를 돌려준다.
 * 서버가 중복·가득 참으로 거절하면 우리 목록이 낡은 것이므로 reload() 로 다시 받는다.
 */
export async function runAddLink(
  state: GithubLinkState,
  rawUrl: string,
  {
    send,
    toError = asIs,
    reload = () => {},
  }: {
    send: (url: string) => Promise<GithubLink>
    toError?: ToError
    reload?: () => void
  },
): Promise<boolean> {
  if (state.loading || busy(state)) return false
  const pre = precheckGithubUrl(rawUrl, state.items)
  if (!pre.ok) {
    state.addError = githubLinkErrorMessage({ code: pre.code })
    return false
  }
  state.adding = true
  state.addError = ''
  try {
    const item = await send(pre.parsed.url)
    state.seq += 1
    if (!state.items.some((existing) => existing.id === item.id))
      state.items = [...state.items, item]
    return true
  } catch (e) {
    const error = toError(e)
    state.addError = githubLinkErrorMessage(error)
    if (error.code !== undefined && OUT_OF_SYNC_CODES.includes(error.code)) reload()
    return false
  } finally {
    state.adding = false
  }
}

/**
 * 링크를 뗀다. 이미 없는 링크(404)는 뗀 것과 같으니 목록에서만 지우고 오류를 보이지 않는다.
 * 성공하면 true, 실패하면 removeError 에 문구를 두고 false 를 돌려준다.
 */
export async function runRemoveLink(
  state: GithubLinkState,
  id: number,
  { send, toError = asIs }: { send: (id: number) => Promise<void>; toError?: ToError },
): Promise<boolean> {
  if (state.loading || busy(state)) return false
  state.removingId = id
  state.removeError = ''
  try {
    await send(id)
    state.seq += 1
    state.items = state.items.filter((item) => item.id !== id)
    return true
  } catch (e) {
    const error = toError(e)
    if (error?.status === 404) {
      state.seq += 1
      state.items = state.items.filter((item) => item.id !== id)
      return true
    }
    state.removeError = githubLinkErrorMessage(error)
    return false
  } finally {
    state.removingId = null
  }
}
