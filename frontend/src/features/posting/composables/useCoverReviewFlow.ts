import { computed, reactive, watch, type Ref } from 'vue'
import {
  APPLY_FAIL_MESSAGE,
  applyFirstQuote,
  pushVersion,
  splitHighlights,
  type CoverVersion,
} from '../coverReviewFlow.ts'
import type { CoverSuggestion } from '@/types/cover'

export type ReviewStep = 1 | 2 | 3

/**
 * 자소서 첨삭 3단계(1 형광펜 제안 → 2 전·후 비교 → 3 마무리)의 화면 상태.
 * 글(text)은 useCoverWorkspace 의 입력 칸을 그대로 쓰되, 쓸 때는 첨삭 결과를 지우지 않는 setText 로 바꾼다(제안을 하나씩 적용하는 동안 결과가 남아야 한다).
 * 상태(처음 글·반영·무시 기록·버전)는 문항 번호(selected)별로 이 composable 안에 둬서, 문항을 오가거나 제안 없는 문항에서 화면이 사라져도 유지된다.
 * 새 첨삭 결과(resetKey)가 오면 모두 지운다. 버전 기록은 화면 안에서만 가진다(저장 API 없음).
 */
interface FlowState {
  step: ReviewStep
  original: string
  applied: number[]
  dismissed: number[]
  activeIndex: number | null
  message: string
  versions: CoverVersion[]
  confirmedText: string | null
}

export function useCoverReviewFlow(
  text: Ref<string>,
  setText: (value: string) => void,
  suggestions: Ref<CoverSuggestion[]>,
  selected: Ref<number>,
  resetKey: Ref<unknown>,
) {
  const states = reactive<Record<number, FlowState>>({})

  /** 현재 문항의 상태가 없으면 지금 글을 처음 글로 삼아 만든다. 화면이 나타날 때 부른다. */
  function ensure() {
    if (!states[selected.value]) {
      states[selected.value] = {
        step: 1,
        original: text.value,
        applied: [],
        dismissed: [],
        activeIndex: null,
        message: '',
        versions: pushVersion([], '처음 글', text.value, []),
        confirmedText: null,
      }
    }
    return states[selected.value]!
  }
  // 새 첨삭 결과가 오면 모든 문항의 기록을 지운다.
  watch(resetKey, () => {
    for (const k of Object.keys(states)) delete states[Number(k)]
  })

  // 읽기용: 아직 상태가 없으면(ensure 전) 빈 상태를 보여 준다. 만드는 일은 ensure 만 한다(계산 속성 안에서 쓰지 않는다).
  const EMPTY: FlowState = {
    step: 1,
    original: '',
    applied: [],
    dismissed: [],
    activeIndex: null,
    message: '',
    versions: [],
    confirmedText: null,
  }
  const cur = () => states[selected.value] ?? EMPTY
  const step = computed(() => cur().step)
  const original = computed(() => cur().original)
  const applied = computed(() => cur().applied)
  const dismissed = computed(() => cur().dismissed)
  const activeIndex = computed(() => cur().activeIndex)
  const message = computed(() => cur().message)
  const versions = computed(() => cur().versions)
  const confirmedText = computed(() => cur().confirmedText)

  const highlight = computed(() =>
    splitHighlights(text.value, suggestions.value, applied.value, dismissed.value),
  )
  const active = computed(() =>
    activeIndex.value === null ? null : (suggestions.value[activeIndex.value] ?? null),
  )
  /** 칠하지 못한(본문에 없거나 겹친) 제안 번호. 목록으로 따로 보여 준다 */
  const unplaced = computed(() =>
    highlight.value.states.flatMap((s, i) => (s === 'missing' || s === 'overlap' ? [i] : [])),
  )
  const pendingCount = computed(
    () => highlight.value.states.filter((s) => s !== 'applied' && s !== 'dismissed').length,
  )
  const isChanged = computed(() => text.value !== original.value)

  function open(index: number | null) {
    const st = ensure()
    st.activeIndex = index
    st.message = ''
  }

  /** 열려 있는 제안을 본문에 적용한다. 본문에 인용이 없으면 이유를 message 에 둔다. */
  function applyActive() {
    const st = ensure()
    const i = st.activeIndex
    const s = active.value
    if (i === null || !s) return
    const result = applyFirstQuote(text.value, s.quote, s.text)
    if (!result.ok) {
      st.message = APPLY_FAIL_MESSAGE[result.reason]
      return
    }
    setText(result.text)
    st.applied = [...st.applied, i]
    st.activeIndex = null
    st.message = ''
  }

  function dismissActive() {
    const st = ensure()
    if (st.activeIndex === null) return
    st.dismissed = [...st.dismissed, st.activeIndex]
    st.activeIndex = null
    st.message = ''
  }

  function goCompare() {
    const st = ensure()
    st.step = 2
    st.activeIndex = null
  }
  function backToEdit() {
    ensure().step = 1
  }
  /** 이대로 확정: 지금 글을 버전으로 남기고 마무리로 간다. */
  function confirm() {
    const st = ensure()
    st.versions = pushVersion(st.versions, `확정 ${st.versions.length}`, text.value, st.applied)
    st.step = 3
  }
  /** 모든 제안을 취소하고 처음 글로 돌린다. */
  function revertAll() {
    const st = ensure()
    setText(st.original)
    st.applied = []
    st.activeIndex = null
    st.message = ''
    st.step = 1
  }
  function restore(id: number) {
    const st = ensure()
    const v = st.versions.find((x) => x.id === id)
    if (!v) return
    setText(v.text)
    // 그 버전에 이미 들어 있던 제안은 반영된 상태로 되돌려, 같은 제안이 다시 적용되지 않게 한다.
    st.applied = [...v.applied]
    st.activeIndex = null
    st.message = ''
  }
  /** 최종본 저장: 지금 글을 "최종" 버전으로 남긴다(글은 입력 칸 임시저장이 따로 보관한다). */
  function markFinal() {
    const st = ensure()
    st.versions = pushVersion(st.versions, '최종본', text.value, st.applied)
    st.confirmedText = text.value
  }

  return {
    step,
    original,
    highlight,
    active,
    activeIndex,
    unplaced,
    pendingCount,
    isChanged,
    message,
    versions,
    confirmedText,
    open,
    applyActive,
    dismissActive,
    goCompare,
    backToEdit,
    confirm,
    revertAll,
    restore,
    markFinal,
    ensure,
  }
}
