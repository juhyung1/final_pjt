// JL19 지원 상태 화면의 "겹친 요청" 규칙 (순수 함수만 둔다. Vue 도, 네트워크 코드도 없다).
// S-20 사이드(내 공고 관리)의 불러오기·저장·삭제와 S-21 탭(지원 현황)의 목록 불러오기를 한곳에 모아 node 테스트
// (tests/application-flows.test.mjs)로 직접 확인한다. 값 규칙·문구는 applicationRules.ts 에 있다.
// state 는 화면이 reactive() 로 감싼 객체이거나 테스트의 평범한 객체다. 함수는 항상 넘겨받은 state 를 통해서만 바꾼다.
import {
  APPLICATION_PAGE_SIZE,
  applicationErrorMessage,
  buildApplicationPayload,
  fieldErrorsToMap,
  validateApplication,
} from './applicationRules.ts'
import type {
  Application,
  ApplicationError,
  ApplicationForm,
  ApplicationListQuery,
  ApplicationListState,
  ApplicationPage,
  ApplicationPayload,
  ApplicationState,
} from '@/types/application'

/** 화면은 toApiError 를 넘긴다. 안 넘기면(테스트) 던져진 객체를 그대로 오류 값으로 쓴다. */
type ToError = (error: unknown) => ApplicationError

const isErrorLike = (error: unknown): error is ApplicationError =>
  typeof error === 'object' && error !== null

const asIs: ToError = (error) => (isErrorLike(error) ? error : {})

// ---------- S-20 내 공고 관리 (공고 하나의 지원 상태) ----------

/**
 * seq 는 번호표다. 불러올 때마다, 그리고 저장·삭제가 성공할 때마다 올라가고, 불러오기 응답은 보낼 때의 번호와 같을 때만 반영한다.
 * 그래서 늦게 온 옛 응답이 방금 저장한(지운) 결과를 되돌리지 못한다. saved 는 서버가 가진 지금 값(없으면 null)이다.
 * notice 는 마지막 동작 결과('saved' | 'deleted' | '')이고 입력을 고치면 화면이 지운다.
 */
export function emptyApplicationState(): ApplicationState {
  return {
    seq: 0,
    loading: true,
    loadError: null,
    saved: null,
    saving: false,
    deleting: false,
    saveError: '',
    fieldErrors: {},
    deleteError: '',
    notice: '',
  }
}

const busy = (state: ApplicationState): boolean => state.saving || state.deleting

/**
 * 이 공고의 내 지원 상태를 불러온다. fetchOne() 은 정규화한 지원 상태를 돌려주고 toError(e) 는 화면에 둘 오류 값을 만든다.
 * 404 APPLICATION_NOT_FOUND 는 오류가 아니라 "아직 남기지 않음"이라 saved 를 null 로 둔다. 저장·삭제가 진행 중이면 시작하지 않는다.
 */
export async function runLoadApplication(
  state: ApplicationState,
  fetchOne: () => Promise<Application>,
  toError: ToError = asIs,
): Promise<void> {
  if (busy(state)) return
  const mySeq = ++state.seq
  state.loading = true
  state.loadError = null
  try {
    const item = await fetchOne()
    if (mySeq !== state.seq) return
    state.saved = item
  } catch (e) {
    if (mySeq !== state.seq) return
    const error = toError(e)
    if (error?.status === 404 && error?.code === 'APPLICATION_NOT_FOUND') {
      state.saved = null
    } else {
      state.saved = null
      state.loadError = error
    }
  } finally {
    if (mySeq === state.seq) state.loading = false
  }
}

interface SaveHandlers {
  send: (payload: ApplicationPayload) => Promise<Application>
  toError?: ToError
}

/**
 * 입력을 저장한다(PUT). 서버에 묻기 전에 규칙에 안 맞는 입력은 fieldErrors 로 알려 준다.
 * 성공하면 응답을 saved 에 두고 true, 실패하면 saveError·fieldErrors 에 문구를 두고 false 를 돌려준다.
 * send(payload) 는 정규화한 응답을 돌려주고 toError(e) 는 화면에 둘 오류 값을 만든다.
 */
export async function runSaveApplication(
  state: ApplicationState,
  form: ApplicationForm,
  { send, toError = asIs }: SaveHandlers,
): Promise<boolean> {
  if (state.loading || busy(state)) return false
  state.notice = ''
  state.deleteError = ''
  const problems = validateApplication(form)
  if (problems.length) {
    state.fieldErrors = fieldErrorsToMap(problems)
    state.saveError = '입력한 내용을 확인해 주세요.'
    return false
  }
  state.saving = true
  state.saveError = ''
  state.fieldErrors = {}
  try {
    const item = await send(buildApplicationPayload(form))
    state.seq += 1
    state.saved = item
    state.notice = 'saved'
    return true
  } catch (e) {
    const error = toError(e)
    state.fieldErrors = fieldErrorsToMap(error?.fieldErrors)
    state.saveError = applicationErrorMessage(error)
    return false
  } finally {
    state.saving = false
  }
}

interface DeleteHandlers {
  send: () => Promise<void>
  toError?: ToError
}

/**
 * 지원 상태를 지운다(DELETE, 이미 없어도 서버가 204 라 다시 눌러도 같다). 성공하면 saved 를 null 로 두고 true,
 * 실패하면 deleteError 에 문구를 두고 false 를 돌려준다.
 */
export async function runDeleteApplication(
  state: ApplicationState,
  { send, toError = asIs }: DeleteHandlers,
): Promise<boolean> {
  if (state.loading || busy(state)) return false
  state.notice = ''
  state.saveError = ''
  state.fieldErrors = {}
  state.deleting = true
  state.deleteError = ''
  try {
    await send()
    state.seq += 1
    state.saved = null
    state.notice = 'deleted'
    return true
  } catch (e) {
    state.deleteError = applicationErrorMessage(toError(e))
    return false
  } finally {
    state.deleting = false
  }
}

// ---------- S-21 지원 현황 (내 지원 상태 목록) ----------

/** 목록 상태. status 가 빈 문자열이면 전체, page 는 0부터. seq 는 불러오기 번호표다. */
export function emptyApplicationListState(): ApplicationListState {
  return { seq: 0, loading: true, error: null, items: [], total: 0, page: 0, status: '' }
}

/**
 * 지금의 status·page 로 목록을 불러온다. fetchPage({ status, page }) 는 { content, totalElements } 를 돌려준다.
 * 응답은 보낼 때의 번호와 같을 때만 반영한다(탭을 빨리 바꿔도 늦게 온 옛 응답이 덮지 않는다).
 * 지운 뒤 마지막 쪽이 비면 그 앞쪽으로 한 번 더 받는다. 실패하면 items 를 비우고 error 에 둔다.
 */
export async function runLoadApplicationList(
  state: ApplicationListState,
  fetchPage: (query: ApplicationListQuery) => Promise<ApplicationPage>,
  toError: ToError = asIs,
): Promise<void> {
  const mySeq = ++state.seq
  state.loading = true
  state.error = null
  try {
    let data = await fetchPage({ status: state.status, page: state.page })
    if (mySeq !== state.seq) return
    if (data.content.length === 0 && state.page > 0) {
      state.page = Math.max(0, Math.ceil(data.totalElements / APPLICATION_PAGE_SIZE) - 1)
      data = await fetchPage({ status: state.status, page: state.page })
      if (mySeq !== state.seq) return
    }
    state.items = data.content
    state.total = data.totalElements
  } catch (e) {
    if (mySeq !== state.seq) return
    state.items = []
    state.total = 0
    state.error = toError(e)
  } finally {
    if (mySeq === state.seq) state.loading = false
  }
}

/** 상태 거르기를 바꾸면 첫 쪽부터 본다. 바꿨으면 true (호출하는 쪽이 다시 불러온다). */
export function selectApplicationStatus(state: ApplicationListState, status: string): boolean {
  if (state.status === status) return false
  state.status = status
  state.page = 0
  return true
}

/** 쪽을 옮긴다. 범위 밖이면 옮기지 않고 false. */
export function goApplicationPage(state: ApplicationListState, page: number): boolean {
  const last = Math.max(0, Math.ceil(state.total / APPLICATION_PAGE_SIZE) - 1)
  if (!Number.isInteger(page) || page < 0 || page > last || page === state.page) return false
  state.page = page
  return true
}
