import { computed, onMounted, reactive, ref, toRefs, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import { todayText } from '@/api/postings'
import {
  createSchedule,
  deleteSchedule,
  discardIdleDraft,
  draftFor,
  emptyScheduleState,
  getSchedules,
  groupByDate,
  monthOf,
  runDeleteSchedule,
  runLoadSchedules,
  runSaveSchedule,
  scheduleTargetKey,
  selectDraftTarget,
  selectScheduleMonth,
  shiftMonth,
  updateSchedule,
} from '@/api/schedules'
import { fieldErrorsToMap } from '@/api/applicationRules'
import { validateSchedule } from '@/api/scheduleRules'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { addDays } from '@/utils/calendar'
import { useHighlightNew } from '@/composables/useHighlightNew'
import { applyBlurError } from '@/utils/fieldValidation'
import type { ApiError } from '@/types/api'
import type { Schedule, ScheduleForm } from '@/types/schedule'
import { NOTHING_STALE, refreshPlan, viewSwitchPlan } from '../scheduleRefresh'
import { useScheduleChoices } from './useScheduleChoices'

/**
 * S-34 지원 관리 화면의 일정 상태. 값 규칙은 api/scheduleRules.ts, 겹친 요청(달을 빨리 넘길 때·저장 직후)은 api/scheduleFlows.ts 에 있고
 * 여기서는 그 함수들을 화면 상태(reactive)에 연결한다. 일정은 이 화면에만 보여 주고 분석 점수·AI 브리핑에는 쓰지 않는다.
 */
export function useSchedulePage(isCalendar: Ref<boolean>) {
  const highlight = useHighlightNew()
  const today = todayText()
  const thisMonth = monthOf(today)

  const state = reactive(emptyScheduleState(thisMonth))
  const {
    loading,
    error,
    items,
    month,
    saving,
    deleting,
    saveError,
    fieldErrors,
    deleteError,
    notice,
  } = toRefs(state)

  const groups = computed(() => groupByDate(items.value))
  const canPrev = computed(() => shiftMonth(month.value, -1) !== null)
  const canNext = computed(() => shiftMonth(month.value, 1) !== null)

  function load() {
    return runLoadSchedules(state, getSchedules, toApiError)
  }
  // ---- 목록 보기: 다가오는 일정(오늘부터 90일)과 지난 일정(그 전 90일) ----
  const UPCOMING_DAYS = 90
  const upcoming = ref<Schedule[]>([])
  const past = ref<Schedule[]>([])
  const showPast = ref(false)
  // 목록 보기의 불러오는 중 표시는 달력의 loading 과 따로 둔다. 삭제·저장이 달력 요청의 번호를 무효로 만들면 그 요청의
  // loading 이 풀리지 않을 수 있어서, 목록이 달력 요청에 기대면 스피너가 계속 남는다.
  const upcomingLoading = ref(true)
  const upcomingError = ref<ApiError | null>(null)
  const pastError = ref<ApiError | null>(null)
  let upcomingSeq = 0
  let pastSeq = 0
  async function loadUpcoming() {
    const mySeq = ++upcomingSeq
    upcomingLoading.value = true
    upcomingError.value = null
    try {
      const rows = await getSchedules({ from: today, to: addDays(today, UPCOMING_DAYS) })
      if (mySeq === upcomingSeq) upcoming.value = rows.items
    } catch (e) {
      // 받아 둔 일정은 두고 목록 보기에만 오류를 보인다. 달력 보기는 자기 달을 따로 받는다.
      if (mySeq === upcomingSeq) upcomingError.value = toApiError(e)
    } finally {
      if (mySeq === upcomingSeq) upcomingLoading.value = false
    }
  }
  async function loadPast() {
    const mySeq = ++pastSeq
    pastError.value = null
    try {
      const rows = await getSchedules({
        from: addDays(today, -UPCOMING_DAYS),
        to: addDays(today, -1),
      })
      if (mySeq === pastSeq) past.value = [...rows.items].reverse()
    } catch (e) {
      if (mySeq === pastSeq) pastError.value = toApiError(e)
    }
  }
  /** 목록 보기에 보일 오류. 일정과 지난 일정이 모두 실패해도 하나만 보인다. */
  const listError = computed(() => upcomingError.value ?? (showPast.value ? pastError.value : null))
  /** 목록 보기의 다시 시도. 실패한 것을 모두 다시 받는다. */
  function retryList() {
    if (upcomingError.value) loadUpcoming()
    if (pastError.value) loadPast()
  }
  function togglePast() {
    showPast.value = !showPast.value
    if (showPast.value) loadPast()
  }
  // 저장·삭제 뒤에는 보이는 보기(달력 또는 목록) 하나만 받고, 다른 보기는 옮겨 갈 때 받는다(scheduleRefresh.ts).
  let stale = { ...NOTHING_STALE }
  function applyLoads(loads: { month: boolean; upcoming: boolean; past: boolean }) {
    if (loads.month) load()
    if (loads.upcoming) loadUpcoming()
    if (loads.past) loadPast()
  }
  function refresh() {
    const plan = refreshPlan(isCalendar.value, showPast.value)
    stale = plan.stale
    applyLoads(plan.loads)
  }
  watch(isCalendar, (toCalendar) => {
    const plan = viewSwitchPlan(toCalendar, stale, showPast.value)
    stale = plan.stale
    applyLoads(plan.loads)
  })
  onMounted(() => {
    load()
    loadUpcoming()
  })

  function goMonth(delta: number) {
    state.notice = ''
    if (selectScheduleMonth(state, delta)) load()
  }

  function goThisMonth() {
    state.notice = ''
    if (selectScheduleMonth(state, thisMonth)) load()
  }

  // ---- 입력창(만들기·고치기) ----
  const formOpen = ref(false)
  // 저장하는 중이 아닐 때 입력창을 닫으면 일부러 버린 것이다. 저장 중에 닫은 것만 실패 때 되돌릴 수 있게 초안을 둔다
  watch(formOpen, (isOpen) => {
    if (!isOpen) discardIdleDraft(state)
  })
  const editing = ref<Schedule | null>(null)
  const { choiceState, choiceOptions, ensureChoices } = useScheduleChoices(editing)
  // 저장하다 실패해 남겨 둔 입력은 같은 대상(새 일정 또는 같은 일정)의 입력창에만 돌려준다
  const formDraft = computed(() => draftFor(state, scheduleTargetKey(editing.value)))

  function openForm(schedule: Schedule | null) {
    editing.value = schedule
    selectDraftTarget(state, scheduleTargetKey(schedule))
    state.notice = ''
    state.saveError = ''
    state.fieldErrors = {}
    formOpen.value = true
    ensureChoices()
  }

  // 입력을 고치면 그 칸의 오류와 지난 저장 오류를 지운다
  function onEdit(field?: string) {
    state.saveError = ''
    if (field && state.fieldErrors[field]) state.fieldErrors = { ...state.fieldErrors, [field]: '' }
  }

  // 칸을 벗어나면(blur) 그 칸만 검사해 오류를 보인다. 오류가 보이는 칸은 입력하는 즉시 지워진다(onEdit).
  function onBlurField(field: string, form: ScheduleForm) {
    state.fieldErrors = applyBlurError(
      state.fieldErrors,
      fieldErrorsToMap(validateSchedule(form)),
      field,
    )
  }

  async function onSubmit(form: ScheduleForm) {
    // 저장이 끝나 창이 닫히는 동안(사라지는 움직임) 다시 눌러도 같은 일정을 또 만들지 않는다
    if (!formOpen.value) return
    const id = editing.value?.id ?? null
    const key = scheduleTargetKey(editing.value)
    const result = await runSaveSchedule(state, form, {
      id,
      send: async (payload) => {
        if (id !== null) return updateSchedule(id, payload)
        const created = await createSchedule(payload)
        highlight.mark(created.id) // 새로 만든 일정 줄을 1초 동안 강조한다
        return created
      },
      toError: toApiError,
    })
    if (result === 'invalid' || result === 'failed') void focusFirstInvalid()
    // 응답을 기다리는 사이 다른 대상의 입력창을 열었으면 그 입력창은 건드리지 않는다
    const sameTarget = scheduleTargetKey(editing.value) === key
    if (result === 'saved') {
      if (sameTarget) formOpen.value = false
      refresh()
    } else if (result === 'gone') {
      // 다른 곳에서 이미 지운 일정: 오류 문구는 입력창에 두고, 목록은 새로 받아 지워진 모습으로 맞춘다
      refresh()
    } else if (result === 'failed' && sameTarget) {
      // 저장 중에 Esc 로 닫았어도 실패 문구가 보이게 다시 연다. 열 때 남겨 둔 초안(formDraft)이 입력을 되돌린다
      formOpen.value = true
    }
  }

  // ---- 삭제 ----
  const confirmOpen = ref(false)
  const deleteTarget = ref<Schedule | null>(null)

  function askDelete(schedule: Schedule) {
    deleteTarget.value = schedule
    state.deleteError = ''
    confirmOpen.value = true
  }

  async function onDelete() {
    const target = deleteTarget.value
    if (!target) return
    const result = await runDeleteSchedule(state, {
      send: () => deleteSchedule(target.id),
      toError: toApiError,
    })
    if (result === 'deleted') {
      confirmOpen.value = false
      refresh()
    }
  }

  return {
    isNewSchedule: highlight.isNew,
    today,
    thisMonth,
    loading,
    error,
    items,
    month,
    saving,
    deleting,
    saveError,
    fieldErrors,
    deleteError,
    notice,
    groups,
    upcoming,
    upcomingLoading,
    upcomingError,
    listError,
    retryList,
    past,
    pastError,
    showPast,
    togglePast,
    canPrev,
    canNext,
    load,
    refresh,
    goMonth,
    goThisMonth,
    formOpen,
    editing,
    onBlurField,
    formDraft,
    choiceState,
    choiceOptions,
    openForm,
    onEdit,
    onSubmit,
    confirmOpen,
    deleteTarget,
    askDelete,
    onDelete,
  }
}
