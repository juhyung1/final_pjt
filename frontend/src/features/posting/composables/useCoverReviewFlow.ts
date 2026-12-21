import { computed, ref, watch, type Ref } from 'vue'
import {
  APPLY_FAIL_MESSAGE,
  applyFirstQuote,
  pushVersion,
  splitHighlights,
  type CoverVersion,
} from '../coverReviewFlow'
import type { CoverSuggestion } from '@/types/cover'

export type ReviewStep = 1 | 2 | 3

/**
 * 자소서 첨삭 3단계(1 형광펜 제안 → 2 전·후 비교 → 3 마무리)의 화면 상태.
 * 글(text)은 useCoverWorkspace 의 입력 칸을 그대로 쓰되, 쓸 때는 첨삭 결과를 지우지 않는 setText 로 바꾼다(제안을 하나씩 적용하는 동안 결과가 남아야 한다).
 * 첨삭 결과(suggestions 배열)가 새로 오면 처음 글·반영·무시 기록·버전을 모두 새로 시작한다. 버전 기록은 이 화면 안에서만 가진다(저장 API 없음).
 */
export function useCoverReviewFlow(
  text: Ref<string>,
  setText: (value: string) => void,
  suggestions: Ref<CoverSuggestion[]>,
) {
  const step = ref<ReviewStep>(1)
  const original = ref(text.value)
  const applied = ref<number[]>([])
  const dismissed = ref<number[]>([])
  const activeIndex = ref<number | null>(null)
  const message = ref('')
  const versions = ref<CoverVersion[]>(pushVersion([], '처음 글', text.value))
  const confirmedText = ref<string | null>(null)

  watch(suggestions, () => reset())

  function reset() {
    step.value = 1
    original.value = text.value
    applied.value = []
    dismissed.value = []
    activeIndex.value = null
    message.value = ''
    versions.value = pushVersion([], '처음 글', text.value)
    confirmedText.value = null
  }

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
    activeIndex.value = index
    message.value = ''
  }

  /** 열려 있는 제안을 본문에 적용한다. 본문에 인용이 없으면 이유를 message 에 둔다. */
  function applyActive() {
    const i = activeIndex.value
    const s = active.value
    if (i === null || !s) return
    const result = applyFirstQuote(text.value, s.quote, s.text)
    if (!result.ok) {
      message.value = APPLY_FAIL_MESSAGE[result.reason]
      return
    }
    setText(result.text)
    applied.value = [...applied.value, i]
    activeIndex.value = null
    message.value = ''
  }

  function dismissActive() {
    if (activeIndex.value === null) return
    dismissed.value = [...dismissed.value, activeIndex.value]
    activeIndex.value = null
    message.value = ''
  }

  function goCompare() {
    step.value = 2
    activeIndex.value = null
  }
  function backToEdit() {
    step.value = 1
  }
  /** 이대로 확정: 지금 글을 버전으로 남기고 마무리로 간다. */
  function confirm() {
    versions.value = pushVersion(versions.value, `확정 ${versions.value.length}`, text.value)
    step.value = 3
  }
  /** 모든 제안을 취소하고 처음 글로 돌린다. */
  function revertAll() {
    setText(original.value)
    applied.value = []
    activeIndex.value = null
    message.value = ''
    step.value = 1
  }
  function restore(id: number) {
    const v = versions.value.find((x) => x.id === id)
    if (!v) return
    setText(v.text)
    applied.value = []
  }
  /** 최종본 저장: 지금 글을 "최종" 버전으로 남긴다(글은 입력 칸 임시저장이 따로 보관한다). */
  function markFinal() {
    versions.value = pushVersion(versions.value, '최종본', text.value)
    confirmedText.value = text.value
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
  }
}
