// JL15 공유 화면의 "겹친 요청" 규칙 (순수 함수만 둔다. Vue 도, 네트워크 코드도 없다).
// 응답이 늦게 오는 동안 사용자가 모달을 닫았다 다시 열거나 목록을 새로 불러와도 옛 요청의 응답이 지금 화면을 덮어쓰지 않게 하는
// 번호표(세대) 검사를 한곳에 모아 node 테스트(tests/share-flows.test.mjs)로 직접 확인한다.
// state 는 화면이 reactive() 로 감싼 객체이거나 테스트의 평범한 객체다. 함수는 항상 넘겨받은 state 를 통해서만 바꾼다.
import { appendSharePage, emptySharePaging } from './shareRules.ts'
import type {
  ShareCreateState,
  ShareError,
  ShareItem,
  ShareLink,
  ShareList,
  ShareListState,
} from '@/types/share'

/** 화면은 toApiError 를 넘긴다. 안 넘기면(테스트) 던져진 객체를 그대로 오류 값으로 쓴다. */
type ToError = (error: unknown) => ShareError

const asIs: ToError = (error) => (typeof error === 'object' && error !== null ? error : {})

// ---- S-10 공유 만들기 모달 ----

/**
 * 모달이 한 번 열려 있는 동안을 "세션"이라 부른다. 열 때와 닫을 때마다 session 번호가 올라가고,
 * 요청은 보낼 때의 번호를 들고 있다가 응답이 왔을 때 번호가 같을 때만 화면에 반영한다.
 * created 는 방금 만든 링크({ url, expiresAt }), error 는 만들기 실패 문구다.
 */
export function emptyCreateState(): ShareCreateState {
  return { session: 0, creating: false, created: null, error: '' }
}

/** 모달을 열 때: 새 세션. 날아가 있는 옛 요청의 응답은 버려지고 만들기 버튼은 다시 눌러진다. */
export function startCreateSession(state: ShareCreateState): void {
  state.session += 1
  state.creating = false
  state.created = null
  state.error = ''
}

/** 모달을 닫을 때: 세션을 끝낸다. 링크 원문(토큰)이 든 created 도 여기서 지운다. */
export function endCreateSession(state: ShareCreateState): void {
  state.session += 1
  state.creating = false
  state.created = null
}

/**
 * 링크 만들기 한 번. send 는 요청을 보내는 함수다(보낼 값은 이 함수를 부르는 시점에 정해 둔다).
 * onSuccess(결과) 는 화면에 둘 created 값을, onFail(오류) 는 보일 문구를 돌려준다. 둘 다 세션이 그대로일 때만 불린다.
 * 닫았다가 다시 연 사이에 온 응답은 옛 요청(옛 공개 범위)의 것이라 화면 상태를 바꾸지 않는다. 다만 성공한 요청은 서버에
 * 링크를 이미 만들었으니(토큰은 버려져 아무도 열 수 없다. 공유 관리에서 회수할 수 있다) 열린 개수를 다시 받도록 onDiscard 를 부른다.
 */
export async function runCreate<T>(
  state: ShareCreateState,
  send: () => Promise<T>,
  {
    onSuccess,
    onFail,
    onDiscard = () => {},
  }: {
    onSuccess: (result: T) => ShareLink
    onFail: (error: unknown) => string
    onDiscard?: () => void
  },
): Promise<void> {
  if (state.creating) return
  const session = state.session
  state.creating = true
  state.error = ''
  try {
    const result = await send()
    if (state.session !== session) {
      onDiscard()
      return
    }
    state.created = onSuccess(result)
  } catch (e) {
    if (state.session !== session) return
    state.error = onFail(e)
  } finally {
    if (state.session === session) state.creating = false
  }
}

// ---- S-31 공유 목록 ----

/**
 * seq 는 "전체 새로고침" 번호표다. 새로고침이 시작될 때마다 올라가고, 그 전에 보낸 "더 보기"의 응답은 버려진다.
 * paging 은 받은 항목과 다음에 요청할 쪽 번호(shareRules.ts 의 appendSharePage)다.
 */
export function emptyListState(): ShareListState {
  return {
    seq: 0,
    loading: true,
    loadError: null,
    paging: emptySharePaging(),
    moreLoading: false,
    moreError: null,
    refreshError: null,
  }
}

/**
 * 첫 쪽부터 다시 불러온다. 진행 중이던 "더 보기"는 이 번호표로 버려지므로 그 요청이 상태를 되돌려 주지 못한다.
 * 그래서 여기서 쪽 번호와 더 보기 상태(moreLoading·moreError)를 처음으로 되돌린다. 되돌리지 않으면
 * 새로고침 뒤에도 moreLoading 이 true 로 남아 "더 보기" 버튼이 사라진 채 돌아오지 않는다.
 * fetchPage(page) 는 한 쪽을 받아 오는 함수, toError(e) 는 화면에 둘 오류 값을 만드는 함수다.
 */
export async function runLoad(
  state: ShareListState,
  fetchPage: (page: number) => Promise<ShareList>,
  toError: ToError = asIs,
): Promise<void> {
  const mySeq = ++state.seq
  state.loading = true
  state.loadError = null
  state.paging = emptySharePaging()
  state.moreLoading = false
  state.moreError = null
  state.refreshError = null
  try {
    const data = await fetchPage(0)
    if (mySeq !== state.seq) return
    state.paging = appendSharePage(emptySharePaging(), data)
  } catch (e) {
    if (mySeq !== state.seq) return
    state.loadError = toError(e)
  } finally {
    if (mySeq === state.seq) state.loading = false
  }
}

/**
 * 연장·회수·다시 만들기 뒤의 새로고침. 목록을 로딩 표시로 바꾸면 화면이 짧아져 스크롤이 위로 튀므로,
 * 보이는 목록을 둔 채 "더 보기"로 받은 쪽까지 다시 받아 한 번에 바꾼다. 보이는 목록이 없으면 처음 불러오기(runLoad)와 같다.
 * 이 새로고침이 실패했으면 목록을 그대로 두고 refreshError 에 담은 뒤 true 를 돌려준다. 뒤에 시작한 새로고침이 있으면 결과를 버린다.
 */
export async function runRefresh(
  state: ShareListState,
  fetchPage: (page: number) => Promise<ShareList>,
  toError: ToError = asIs,
): Promise<boolean> {
  if (state.paging.items.length === 0) {
    await runLoad(state, fetchPage, toError)
    return false
  }
  const mySeq = ++state.seq
  state.moreLoading = false
  state.moreError = null
  state.refreshError = null
  try {
    let next = emptySharePaging()
    let received = 0
    do {
      const data = await fetchPage(next.nextPage)
      if (mySeq !== state.seq) return false
      next = appendSharePage(next, data)
      received = data.content.length
      // 받는 사이에 "더 보기"로 쪽이 늘었으면 그 쪽까지 받는다.
    } while (received > 0 && next.nextPage < state.paging.nextPage)
    state.paging = next
    return false
  } catch (e) {
    if (mySeq !== state.seq) return false
    state.refreshError = toError(e)
    return true
  }
}

/**
 * 서버가 받아들인 변경을 그 카드에 바로 반영한다. 새로고침을 기다리는 동안이나 실패했을 때도 카드가 사실과 맞고,
 * 회수한 링크를 또 회수하려는 일이 없다. openDelta 는 열려 있는 링크 수의 변화다.
 */
export function patchShareItem(
  state: ShareListState,
  id: number,
  patch: Partial<ShareItem>,
  openDelta: number,
): void {
  const { paging } = state
  if (!paging.items.some((item) => item.id === id)) return
  state.paging = {
    ...paging,
    items: paging.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    openCount: paging.openCount === null ? null : paging.openCount + openDelta,
  }
}

/**
 * 다음 쪽을 붙인다. 다음 쪽 번호는 중복을 뺀 개수로 계산하지 않고 paging.nextPage 를 쓴다(실패하면 같은 쪽을 다시 부른다).
 * 부르는 사이에 전체 새로고침이 시작되면 이 응답은 버려지고, 상태 정리는 새로고침(runLoad)이 맡는다.
 */
export async function runLoadMore(
  state: ShareListState,
  fetchPage: (page: number) => Promise<ShareList>,
  toError: ToError = asIs,
): Promise<void> {
  if (state.moreLoading) return
  const mySeq = state.seq
  state.moreLoading = true
  state.moreError = null
  try {
    const data = await fetchPage(state.paging.nextPage)
    if (mySeq !== state.seq) return
    state.paging = appendSharePage(state.paging, data)
  } catch (e) {
    if (mySeq === state.seq) state.moreError = toError(e)
  } finally {
    if (mySeq === state.seq) state.moreLoading = false
  }
}
