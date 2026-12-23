import { computed, reactive, type Ref } from 'vue'
import {
  APPLY_FAIL_MESSAGE,
  applyFirstQuote,
  pushVersion,
  reviewItems,
  splitMarks,
  type CoverVersion,
  type ReviewItem,
  type TextMark,
} from '../coverReviewFlow.ts'
import type { CoverClaim, CoverSuggestion } from '@/types/cover'

/** 글 자리에 보이는 것: 직접 고치기 · 형광펜(첨삭 보기) · 처음과 비교 */
export type CoverView = 'write' | 'review' | 'compare'

/**
 * 자소서 첨삭의 화면 상태. 고칠 제안과 근거 부족을 한 줄로 세워 하나씩 처리한다.
 * 글(text)은 useCoverWorkspace 의 입력 칸을 그대로 쓰되, 쓸 때는 첨삭 결과를 지우지 않는 setText 로 바꾼다(제안을 하나씩 적용하는 동안 결과가 남아야 한다).
 * 상태(처음 글·적용·넘김 기록·버전)는 열쇠(key: 문항과 첨삭 결과마다 다르다)별로 이 composable 안에 둬서, 문항을 오가도 유지된다.
 * 새 첨삭을 받으면 열쇠가 바뀌어 그 문항만 새로 시작한다. 버전 기록은 화면 안에서만 가진다(저장 API 없음).
 */
interface FlowState {
  view: CoverView
  original: string
  applied: string[]
  /** 무시한 제안과 넘긴 근거 부족 */
  dismissed: string[]
  activeId: string | null
  message: string
  versions: CoverVersion[]
}

interface Options {
  text: Ref<string>
  setText: (value: string) => void
  suggestions: Ref<CoverSuggestion[]>
  claims: Ref<CoverClaim[]>
  key: Ref<string>
}

export function useCoverReviewFlow({ text, setText, suggestions, claims, key }: Options) {
  const states = reactive<Record<string, FlowState>>({})
  const createState = (original: string, versions: CoverVersion[] = []): FlowState => ({
    view: 'review',
    original,
    applied: [],
    dismissed: [],
    activeId: null,
    message: '',
    versions,
  })

  /** 현재 문항의 상태가 없으면 지금 글을 처음 글로 삼아 만든다. 첨삭 결과가 나타날 때 부른다. */
  function ensure() {
    states[key.value] ??= createState(text.value, pushVersion([], '처음 글', text.value))
    return states[key.value]!
  }
  // 읽기용: 아직 상태가 없으면(ensure 전) 빈 상태를 보여 준다. 만드는 일은 ensure 만 한다(계산 속성 안에서 쓰지 않는다).
  const EMPTY = createState('')
  const cur = () => states[key.value] ?? EMPTY
  const view = computed(() => cur().view)
  const original = computed(() => cur().original)
  const message = computed(() => cur().message)
  const versions = computed(() => cur().versions)
  const isChanged = computed(() => text.value !== original.value)

  const items = computed(() => reviewItems(original.value, suggestions.value, claims.value))
  const isPending = (item: ReviewItem) =>
    !cur().applied.includes(item.id) && !cur().dismissed.includes(item.id)
  const pending = computed(() => items.value.filter(isPending))
  /** 지금 카드로 보여 줄 것. 고른 것이 없거나 이미 처리했으면 남은 것 중 첫째 */
  const current = computed(
    () => pending.value.find((i) => i.id === cur().activeId) ?? pending.value[0] ?? null,
  )
  const position = computed(() => (current.value ? pending.value.indexOf(current.value) + 1 : 0))
  /** 지금 글에 인용이 남아 있어 형광펜으로 칠해졌는지. 제안은 이때만 적용할 수 있다 */
  const isPlaced = computed(() =>
    Boolean(current.value?.quote && text.value.includes(current.value.quote)),
  )
  const counts = computed(() => {
    const suggestion = pending.value.filter((i) => i.kind === 'suggestion').length
    return {
      total: items.value.length,
      left: pending.value.length,
      done: items.value.length - pending.value.length,
      suggestion,
      claim: pending.value.length - suggestion,
    }
  })
  const segments = computed(() =>
    splitMarks(
      text.value,
      items.value.flatMap((item): TextMark[] => {
        if (isPending(item)) return [{ id: item.id, tone: item.kind, quote: item.quote }]
        return cur().applied.includes(item.id)
          ? [{ id: item.id, tone: 'applied', quote: item.replacement }]
          : []
      }),
    ),
  )

  function open(id: string) {
    const st = ensure()
    st.activeId = id
    st.message = ''
  }
  /** 이전(-1)·다음(+1) 카드. 끝에서는 반대쪽으로 돈다. */
  function move(step: 1 | -1) {
    const list = pending.value
    if (list.length) open(list[(position.value - 1 + step + list.length) % list.length]!.id)
  }
  /** 지금 카드를 처리하고 바로 다음 카드를 연다. */
  function settle(list: 'applied' | 'dismissed') {
    const st = ensure()
    const item = current.value
    if (!item) return
    const next = pending.value[position.value] ?? pending.value[0]
    st[list] = [...st[list], item.id]
    st.activeId = next && next.id !== item.id ? next.id : null
    st.message = ''
  }
  /** 지금 제안을 글에 적용한다. 적용할 수 없으면 이유를 message 에 둔다. */
  function apply() {
    const item = current.value
    if (item?.kind !== 'suggestion') return
    const st = ensure()
    const result = applyFirstQuote(text.value, item.quote, item.replacement)
    if (!result.ok) {
      st.activeId = item.id
      st.message = APPLY_FAIL_MESSAGE[result.reason]
      return
    }
    setText(result.text)
    settle('applied')
  }

  function show(next: CoverView) {
    const st = ensure()
    // 비교를 열 때 지금 글을 버전으로 남긴다. 되돌린 뒤에도 고친 글로 돌아올 수 있다.
    if (next === 'compare' && !st.versions.some((v) => v.text === text.value))
      st.versions = pushVersion(
        st.versions,
        `고친 글 ${st.versions.length}`,
        text.value,
        st.applied,
      )
    st.view = next
  }
  function put(value: string, applied: string[]) {
    const st = ensure()
    setText(value)
    st.applied = [...applied]
    st.activeId = null
    st.message = ''
  }
  /** 다시 쓴 글로 통째로 바꾼다. 바꾸기 전 글도 버전으로 남겨 되돌릴 수 있고, 바로 처음 글과 비교해 보여 준다. */
  function replaceAll(label: string, value: string) {
    show('compare')
    put(value, [])
    const st = ensure()
    st.versions = pushVersion(st.versions, label, value)
  }
  /** 적용한 제안을 모두 취소하고 처음 글로 돌린다. */
  const revertAll = () => put(ensure().original, [])
  /** 그 버전에 이미 들어 있던 제안은 적용된 상태로 되돌려, 같은 제안이 다시 적용되지 않게 한다. */
  function restore(id: number) {
    const version = ensure().versions.find((v) => v.id === id)
    if (version) put(version.text, version.applied)
  }
  /**
   * 최종본 저장: 서버에 보내기 직전에 부르고, 저장에 성공하면 돌려받은 함수를 부른다.
   * 기다리는 동안 글을 더 고치거나 문항을 옮겨도 보낸 그 문항의 그 글만 "최종본"으로 남는다.
   */
  function prepareFinal() {
    const st = ensure()
    const sent = text.value
    const applied = [...st.applied]
    return () => {
      const last = st.versions.at(-1)
      // 비교를 열 때 남긴 같은 글이면 이름만 "최종본"으로 바꾼다(같은 글이 두 줄이 되지 않게).
      st.versions =
        last && last.id > 1 && last.text === sent
          ? [...st.versions.slice(0, -1), { ...last, label: '최종본' }]
          : pushVersion(st.versions, '최종본', sent, applied)
    }
  }

  return {
    view,
    original,
    message,
    versions,
    isChanged,
    items,
    current,
    position,
    isPlaced,
    counts,
    segments,
    open,
    move,
    apply,
    dismiss: () => settle('dismissed'),
    show,
    replaceAll,
    revertAll,
    restore,
    prepareFinal,
    ensure,
  }
}
