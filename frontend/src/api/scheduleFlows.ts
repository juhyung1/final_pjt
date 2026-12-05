// JL20 내 일정 화면(S-34)의 "겹친 요청" 규칙 (순수 함수만 둔다. Vue 도, 네트워크 코드도 없다).
// 한 달 목록 불러오기·일정 저장(만들기·바꾸기)·삭제를 한곳에 모아 node 테스트(tests/schedule-flows.test.mjs)로 직접 확인한다.
// 값 규칙·문구는 scheduleRules.ts 에 있다.
// state 는 화면이 reactive() 로 감싼 객체이거나 테스트의 평범한 객체다. 함수는 항상 넘겨받은 state 를 통해서만 바꾼다.
import { fieldErrorsToMap } from './applicationRules.ts'
import {
  buildSchedulePayload,
  scheduleTargetKey,
  monthOf,
  monthRange,
  isMonthText,
  scheduleErrorMessage,
  shiftMonth,
  validateSchedule,
} from './scheduleRules.ts'
import type {
  Schedule,
  ScheduleError,
  ScheduleForm,
  SchedulePayload,
  ScheduleRange,
  ScheduleState,
} from '@/types/schedule'

/** 화면은 toApiError 를 넘긴다. 안 넘기면(테스트) 던져진 객체를 그대로 오류 값으로 쓴다. */
type ToError = (error: unknown) => ScheduleError

const asIs: ToError = (error) => (typeof error === 'object' && error !== null ? error : {})

/**
 * seq 는 번호표다. 불러올 때마다, 그리고 저장·삭제가 성공할 때마다 올라가고, 불러오기 응답은 보낼 때의 번호와 같을 때만 반영한다.
 * 그래서 달을 빨리 넘기거나 저장 직후에 늦게 온 옛 응답이 화면을 되돌리지 못한다. month 는 보고 있는 달(yyyy-MM).
 * notice 는 마지막 동작 결과('created' | 'updated' | 'deleted' | '')이고 화면이 새 동작을 시작하면 지운다.
 * draft 는 보낸 입력의 복사본 { key, form } 이다(key 는 scheduleTargetKey). 저장이 끝나기 전에 입력창을 닫았다가 저장이 실패해도
 * 다시 열 때 입력을 되돌리려고 남기고, 저장이 성공하거나 다른 대상의 입력창을 열면 지운다.
 */
export function emptyScheduleState(month: string): ScheduleState {
  return {
    seq: 0,
    loading: true,
    error: null,
    items: [],
    month,
    saving: false,
    deleting: false,
    saveError: '',
    fieldErrors: {},
    deleteError: '',
    notice: '',
    draft: null,
  }
}

const busy = (state: ScheduleState): boolean => state.saving || state.deleting

/**
 * 보고 있는 달의 일정을 불러온다. fetchRange({ from, to }) 는 { items } 를 돌려주고 toError(e) 는 화면에 둘 오류 값을 만든다.
 * 응답은 보낼 때의 번호와 같을 때만 반영한다. 실패하면 items 를 비우고 error 에 둔다.
 */
export async function runLoadSchedules(
  state: ScheduleState,
  fetchRange: (range: ScheduleRange) => Promise<{ items: Schedule[] }>,
  toError: ToError = asIs,
): Promise<void> {
  const mySeq = ++state.seq
  state.loading = true
  state.error = null
  try {
    const data = await fetchRange(monthRange(state.month))
    if (mySeq !== state.seq) return
    state.items = data.items
  } catch (e) {
    if (mySeq !== state.seq) return
    state.items = []
    state.error = toError(e)
  } finally {
    if (mySeq === state.seq) state.loading = false
  }
}

/**
 * 보는 달을 바꾼다(delta: 한 달씩 ±1, 또는 month 글자). 서버가 받는 범위(2000-01~2100-12) 밖이면 옮기지 않고 false.
 * 바꿨으면 true (호출하는 쪽이 다시 불러온다).
 */
export function selectScheduleMonth(state: ScheduleState, target: number | string): boolean {
  const next = typeof target === 'number' ? shiftMonth(state.month, target) : target
  if (next === null || !isMonthText(next) || shiftMonth(next, 0) === null || next === state.month)
    return false
  state.month = next
  return true
}

/**
 * 입력창을 어떤 대상(scheduleTargetKey)으로 열려 한다. 남겨 둔 초안이 다른 대상의 것이면 지운다(같은 대상이면 그대로 둔다).
 */
export function selectDraftTarget(state: ScheduleState, key: string): void {
  if (state.draft && state.draft.key !== key) state.draft = null
}

/**
 * 입력창이 닫혔다. 저장하는 중이 아니면 사용자가 일부러 닫은 것이므로 초안을 버린다(다시 열면 빈 입력·저장된 값).
 * 저장하는 중에 닫았으면 그 저장이 실패했을 때 되돌릴 수 있게 초안을 둔다.
 */
export function discardIdleDraft(state: ScheduleState): void {
  if (!state.saving) state.draft = null
}

/**
 * 이 대상의 입력창에 돌려줄 초안(입력값 객체) 또는 null. 입력창이 열릴 때 formForOpen 에 넘긴다.
 */
export function draftFor(state: ScheduleState, key: string): ScheduleForm | null {
  return state.draft && state.draft.key === key ? state.draft.form : null
}

/** 일정 저장 결과. */
export type SaveScheduleResult = 'saved' | 'invalid' | 'gone' | 'failed' | 'busy'

/**
 * 일정을 저장한다(id 가 없으면 만들기 POST, 있으면 바꾸기 PATCH). 서버에 묻기 전에 규칙에 안 맞는 입력은 fieldErrors 로 알려 준다.
 * send(payload) 는 정규화한 응답을 돌려주고 toError(e) 는 화면에 둘 오류 값을 만든다.
 * 결과: 'saved' | 'invalid'(입력 오류, 요청 안 보냄) | 'gone'(이미 지워진 일정, 404 SCHEDULE_NOT_FOUND) | 'failed' | 'busy'(다른 저장·삭제 중).
 * 성공하면 저장한 일정이 있는 달로 보는 달을 옮긴다(다른 달에 만들어도 방금 만든 일정이 보이게). 호출하는 쪽이 다시 불러온다.
 */
export async function runSaveSchedule(
  state: ScheduleState,
  form: ScheduleForm,
  {
    id = null,
    send,
    toError = asIs,
  }: {
    id?: number | null
    send: (payload: SchedulePayload) => Promise<Schedule>
    toError?: ToError
  },
): Promise<SaveScheduleResult> {
  if (busy(state)) return 'busy'
  state.notice = ''
  state.deleteError = ''
  const problems = validateSchedule(form)
  if (problems.length) {
    state.fieldErrors = fieldErrorsToMap(problems)
    state.saveError = '입력한 내용을 확인해 주세요.'
    return 'invalid'
  }
  // 요청을 보내기 전에 입력을 초안으로 남긴다. 응답을 기다리는 사이 입력창을 닫아도(Esc·×) 실패하면 입력을 되돌릴 수 있다.
  state.draft = { key: scheduleTargetKey({ id }), form: { ...form } }
  state.saving = true
  state.saveError = ''
  state.fieldErrors = {}
  try {
    const item = await send(buildSchedulePayload(form))
    state.draft = null
    state.seq += 1
    state.month = monthOf(item.scheduleDate)
    state.notice = id === null ? 'created' : 'updated'
    return 'saved'
  } catch (e) {
    const error = toError(e)
    state.fieldErrors = fieldErrorsToMap(error?.fieldErrors)
    state.saveError = scheduleErrorMessage(error)
    return error?.code === 'SCHEDULE_NOT_FOUND' ? 'gone' : 'failed'
  } finally {
    state.saving = false
  }
}

/** 일정 삭제 결과. */
export type DeleteScheduleResult = 'deleted' | 'failed' | 'busy'

/**
 * 일정을 지운다(DELETE). 이미 지워진 일정(404 SCHEDULE_NOT_FOUND)은 원하던 결과라 성공으로 본다(더블클릭·다른 기기에서 지운 경우).
 * 결과: 'deleted' | 'failed'(deleteError 에 문구) | 'busy'. 성공하면 호출하는 쪽이 다시 불러온다.
 */
export async function runDeleteSchedule(
  state: ScheduleState,
  { send, toError = asIs }: { send: () => Promise<void>; toError?: ToError },
): Promise<DeleteScheduleResult> {
  if (busy(state)) return 'busy'
  state.notice = ''
  state.saveError = ''
  state.fieldErrors = {}
  state.deleting = true
  state.deleteError = ''
  try {
    await send()
    state.seq += 1
    state.notice = 'deleted'
    return 'deleted'
  } catch (e) {
    const error = toError(e)
    if (error?.code === 'SCHEDULE_NOT_FOUND') {
      state.seq += 1
      state.notice = 'deleted'
      return 'deleted'
    }
    state.deleteError = scheduleErrorMessage(error)
    return 'failed'
  } finally {
    state.deleting = false
  }
}
