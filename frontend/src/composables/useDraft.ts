import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { createLeaveDecision, parseDraft, shouldRestoreDraft } from '@/utils/draft'

const SAVE_DELAY_MS = 500
/** 화면 안에서 다른 곳으로 가려 할 때 앱의 확인창(BaseConfirm)에 쓰는 문구. 탭을 닫을 때는 브라우저 기본 안내가 뜬다. */
export const DRAFT_LEAVE_TITLE = '이 화면을 나갈까요?'
export const DRAFT_LEAVE_MESSAGE =
  '작성 중인 내용이 임시저장돼 있어요. 돌아오면 이어서 쓸 수 있어요. 탭을 닫으면 사라져요.'

interface Options<T> {
  /** 저장 칸 이름. 계정·글 번호가 들어 있어야 한다(utils/draft.ts draftKey). 아직 모르면 null → 저장하지 않는다 */
  key: () => string | null
  /** 지금 폼 값(JSON 으로 저장할 수 있는 값). 안에서 읽은 반응형 값이 바뀌면 저장이 예약된다 */
  source: () => T
  /** 불러온 임시저장을 폼에 써 넣는다 */
  apply: (value: T) => void
  /** 수정 화면에서 서버 글을 마지막으로 고친 시각(ms). 모르면 임시저장을 새것으로 본다 */
  serverUpdatedAt?: () => number | undefined
  /** false 면 나갈 때 확인(onBeforeRouteLeave·beforeunload)을 붙이지 않는다. 이미 따로 있는 화면용. true 면 화면이 leaveOpen·confirmLeave 로 확인창(BaseConfirm)을 그려야 한다 */
  guard?: boolean
}

/**
 * 작성 중인 폼을 sessionStorage 에 500ms 뒤 임시저장하고(탭을 닫으면 사라짐), 화면이 다시 열리면 이어서 쓰게 한다.
 * 쓰는 순서: 폼의 처음 값이 정해진 뒤(새 글이면 바로, 수정이면 서버 글을 채운 뒤) start() 를 부른다 → 그 값이 "처음 값"이 되고,
 * 임시저장이 있고 처음 값과 다르면 불러와서 restored 가 true 가 된다. 저장에 성공하면 markSubmitted() 로 지우고 확인을 끈다.
 * storage 를 못 쓰는 환경(사생활 보호 모드 등)이면 조용히 저장 없이 동작한다.
 */
export function useDraft<T>(options: Options<T>) {
  const { key, source, apply, serverUpdatedAt = () => undefined, guard = true } = options

  const isStarted = ref(false)
  const isSubmitted = ref(false)
  const restored = ref(false)
  /** 마지막으로 임시저장한 시각(ms). 한 번도 저장하지 않았으면 null("임시저장됨 · 방금 전" 표시용) */
  const lastSavedAt = ref<number | null>(null)
  const baselineJson = ref('')
  /** 나가기 확인창을 열지(화면이 BaseConfirm v-model 로 쓴다) */
  const leaveOpen = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  let activeKey: string | null = null

  const read = (k: string): string | null => {
    try {
      return sessionStorage.getItem(k)
    } catch {
      return null
    }
  }
  function write(k: string, json: string | null) {
    try {
      if (json === null) sessionStorage.removeItem(k)
      else sessionStorage.setItem(k, json)
    } catch {
      // 저장 공간을 못 쓰면 임시저장만 건너뛴다
    }
  }

  function cancelSave() {
    clearTimeout(timer)
    timer = undefined
  }

  /** 지금 값을 한 번 저장(처음 값과 같으면 저장해 둔 것을 지운다) */
  function flush() {
    cancelSave()
    if (!isStarted.value || isSubmitted.value || activeKey === null) return
    const current = JSON.stringify(source())
    if (current === baselineJson.value) {
      write(activeKey, null)
      lastSavedAt.value = null
      return
    }
    const savedAt = Date.now()
    write(activeKey, JSON.stringify({ savedAt, value: JSON.parse(current) as T }))
    lastSavedAt.value = savedAt
  }

  // 폼 값이 바뀌면 500ms 뒤 저장한다(타이핑하는 동안은 계속 미뤄진다)
  const currentJson = computed(() => (isStarted.value ? JSON.stringify(source()) : ''))
  const isDirty = computed(
    () => isStarted.value && !isSubmitted.value && currentJson.value !== baselineJson.value,
  )
  watch(currentJson, () => {
    if (!isStarted.value || isSubmitted.value) return
    cancelSave()
    timer = setTimeout(flush, SAVE_DELAY_MS)
  })

  /** 폼의 처음 값이 정해진 뒤 부른다. baseline 을 주면 그 값이, 안 주면 지금 폼 값이 처음 값이다. */
  function start(baseline?: T) {
    cancelSave()
    isSubmitted.value = false
    restored.value = false
    lastSavedAt.value = null
    activeKey = key()
    baselineJson.value = JSON.stringify(baseline ?? source())
    isStarted.value = true
    if (activeKey === null) return
    const stored = parseDraft<T>(read(activeKey))
    if (shouldRestoreDraft(stored, baselineJson.value, serverUpdatedAt())) {
      apply(stored!.value)
      restored.value = true
    }
  }

  /**
   * 지금 값을 한 번 저장하고 멈춘다(키가 바뀌어 이 칸에 더 저장하면 안 될 때). 다시 start() 하기 전까지 저장·복원하지 않는다.
   * 키를 바꾸는 쪽이 값을 비우기 전에 불러야 한다(캐시된 옛 키로 마지막 값을 남긴다).
   */
  function stop() {
    flush()
    isStarted.value = false
    activeKey = null
    restored.value = false
    lastSavedAt.value = null
  }

  /** 불러온 임시저장을 버리고 처음 값으로 되돌린다 */
  function discard() {
    cancelSave()
    if (activeKey !== null) write(activeKey, null)
    apply(JSON.parse(baselineJson.value) as T)
    restored.value = false
    lastSavedAt.value = null
  }

  /** 저장·제출에 성공했다: 임시저장을 지우고 더는 저장·확인하지 않는다 */
  function markSubmitted() {
    isSubmitted.value = true
    cancelSave()
    if (activeKey !== null) write(activeKey, null)
  }

  /**
   * 저장했지만 화면에 남아 계속 쓴다: 저장한 값을 새 처음 값으로 삼는다. 기다리는 동안 더 쓴 글이 있으면 임시저장을 바로 남기고,
   * 없으면 지운다(더 타이핑하지 않아도 새로고침에 잃지 않게).
   */
  function rebase(baseline: T) {
    baselineJson.value = JSON.stringify(baseline)
    restored.value = false
    flush()
  }

  // 막은 이동을 끝내지 않고 확인창의 답을 기다린다. "나가기"면 원래 이동을 그대로 이어 가서(push 로 바꾸지 않아서)
  // 브라우저 뒤로 가기·취소 버튼(router.back)의 기록과 스크롤 위치가 그대로 지켜진다. "취소"·창 닫기는 머문다.
  const leaveDecision = createLeaveDecision()
  /** 확인창에서 "나가기": 막아 둔 이동을 이어 간다. 이때 onBeforeUnmount 의 flush 가 마지막 값을 임시저장한다. */
  function confirmLeave() {
    leaveOpen.value = false
    leaveDecision.settle(true)
  }

  if (guard) {
    // 작성 중에 다른 화면으로 가려 하면 막고 앱의 확인창을 연다(네이티브 confirm 대신).
    onBeforeRouteLeave(() => {
      if (!isDirty.value) return true
      leaveOpen.value = true
      return leaveDecision.wait()
    })
    // 확인창이 "나가기" 없이 닫히면(취소·Esc·바깥 눌러 닫기) 이동을 취소한다. 나가기는 이미 처리돼 여기서는 아무 일도 없다.
    watch(leaveOpen, (open) => {
      if (!open) leaveDecision.settle(false)
    })
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty.value) return
      flush()
      e.preventDefault()
    }
    onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
    onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))
  }
  // 화면을 떠날 때 예약된 저장을 바로 해 둔다
  onBeforeUnmount(flush)

  return {
    start,
    stop,
    restored,
    lastSavedAt,
    isDirty,
    discard,
    markSubmitted,
    rebase,
    leaveOpen,
    confirmLeave,
  }
}
