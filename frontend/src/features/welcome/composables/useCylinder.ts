import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { DEG_PER_PX, nearestTurn, nextTurn, prevTurn, snapTurn, wrapIndex } from '../utils/cylinder'
import { prefersReducedMotion, subscribeFrame } from './useScrollEngine'
import { useInView } from './useInView'

// 실린더 캐러셀 조작. 가만히 두면 옆으로 천천히 흐르고, 끌기·카드 누르기·방향키로 직접 넘긴다.
// 마우스를 올리거나 키보드 초점이 있으면 멈추고, 직접 넘긴 뒤에는 잠깐 쉬었다가 다시 흐른다.
// 페이지 스크롤(휠·세로 밀기)은 건드리지 않는다. 동작 줄이기에서는 저절로 흐르지 않는다.

/** 이보다 적게 움직이면 끌기가 아니라 누르기로 본다(px) */
const DRAG_START_PX = 6
/** 저절로 흐르는 속도(초당 칸 수). 카드 한 장에 약 5초 */
const DRIFT_PER_SEC = 0.2
/** 직접 넘긴 뒤 다시 흐르기까지(초) */
const REST_SEC = 2.5

export function useCylinder(stage: Ref<HTMLElement | null>, count: number) {
  const turn = ref(0)
  const dragX = ref(0)
  const isDragging = ref(false)
  const isDrifting = ref(false)
  const isHovered = ref(false)
  const isFocused = ref(false)
  /** 직접 넘겨서 앞에 온 카드 번호. 화면 읽기에 알릴 때만 쓴다(저절로 흐를 때는 알리지 않는다). */
  const picked = ref<number | null>(null)
  const angle = computed(() => -turn.value * (360 / count) + dragX.value * DEG_PER_PX)

  let pointerId: number | null = null
  let startX = 0
  let hasDragged = false
  let rest = 0

  function moveTo(target: number) {
    isDrifting.value = false
    rest = REST_SEC
    turn.value = target
    picked.value = wrapIndex(target, count)
  }

  const { inView } = useInView(stage, '0px', { threshold: 0.2, once: false })
  let stop: (() => void) | null = null
  function drift({ dt }: { dt: number }) {
    if (isHovered.value || isFocused.value || pointerId !== null) {
      isDrifting.value = false
      return
    }
    rest -= dt
    if (rest > 0) return
    isDrifting.value = true
    turn.value += dt * DRIFT_PER_SEC
  }
  onMounted(() => {
    if (prefersReducedMotion()) return
    watch(
      inView,
      (visible) => {
        stop?.()
        stop = visible ? subscribeFrame(drift) : null
      },
      { immediate: true },
    )
  })
  onBeforeUnmount(() => stop?.())

  function release() {
    pointerId = null
    dragX.value = 0
    isDragging.value = false
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return
    pointerId = event.pointerId
    startX = event.clientX
    hasDragged = false
    isDrifting.value = false
  }
  function onPointerMove(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    // 창 밖에서 버튼을 뗀 마우스
    if (event.buttons === 0) return release()
    const dx = event.clientX - startX
    if (!isDragging.value) {
      if (Math.abs(dx) < DRAG_START_PX) return
      isDragging.value = true
      hasDragged = true
      ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
    }
    dragX.value = dx
  }
  function onPointerUp(event: PointerEvent) {
    if (event.pointerId !== pointerId) return
    if (isDragging.value) moveTo(snapTurn(turn.value, dragX.value, count))
    release()
  }

  /** 끌고 난 뒤에 따라오는 click 은 무시한다. */
  function onCardClick(index: number) {
    if (!hasDragged) moveTo(nearestTurn(turn.value, index, count))
  }

  function onKeydown(event: KeyboardEvent) {
    const targets: Record<string, () => number> = {
      ArrowRight: () => nextTurn(turn.value),
      ArrowLeft: () => prevTurn(turn.value),
      Home: () => nearestTurn(turn.value, 0, count),
      End: () => nearestTurn(turn.value, count - 1, count),
    }
    const target = targets[event.key]
    if (!target || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    // 마우스로 눌러 둔 뒤 방향키를 쓰는 경우에도 멈춘다
    isFocused.value = true
    moveTo(target())
  }

  const handlers = {
    pointerdown: onPointerDown,
    pointermove: onPointerMove,
    pointerup: onPointerUp,
    // 세로로 밀어 페이지가 스크롤되면 브라우저가 취소한다. 카드는 그대로 둔다.
    pointercancel: release,
    // 터치에는 "올려 둔" 상태가 없으므로 마우스만 본다.
    pointerenter: (event: PointerEvent) => (isHovered.value = event.pointerType === 'mouse'),
    pointerleave: () => (isHovered.value = false),
    // 마우스로 누른 초점은 멈춤으로 치지 않는다.
    focus: () => (isFocused.value = stage.value?.matches(':focus-visible') ?? false),
    blur: () => (isFocused.value = false),
    keydown: onKeydown,
  }

  return {
    angle,
    picked,
    isMoving: computed(() => isDragging.value || isDrifting.value),
    onCardClick,
    handlers,
  }
}
