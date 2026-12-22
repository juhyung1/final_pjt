import { computed, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { dragTurns, nearestTurn, nextTurn, prevTurn, wrapIndex } from '../utils/cylinder'
import { prefersReducedMotion, subscribeFrame } from './useScrollEngine'
import { useInView } from './useInView'

// 실린더 캐러셀 조작. 옆으로 천천히 흐르고, 누른 채 끌면 끈 만큼 따라오며 놓은 자리에서 다시 흐른다.
// 마우스를 올리기만 해서는 멈추지 않는다. 옆 카드 누르기와 방향키로도 넘기고, 키보드 초점이 있는 동안에는 멈춘다.
// 페이지 스크롤(휠·세로 밀기)은 건드리지 않는다. 동작 줄이기에서는 저절로 흐르지 않는다.

/** 이보다 적게 움직이면 끌기가 아니라 누르기로 본다(px) */
const DRAG_START_PX = 6
/** 저절로 흐르는 속도(초당 칸 수). 카드 한 장에 약 5초 */
const DRIFT_PER_SEC = 0.2
/** 누르기·방향키로 넘기는 전환(0.5초)이 끝난 뒤 다시 흐르기까지(초) */
const REST_SEC = 0.6

export function useCylinder(stage: Ref<HTMLElement | null>, radius: Ref<number>, count: number) {
  const turn = ref(0)
  const dragX = ref(0)
  const isDragging = ref(false)
  const isDrifting = ref(false)
  const isFocused = ref(false)
  /** 직접 넘겨서 앞에 온 카드 번호. 화면 읽기에 알릴 때만 쓴다(저절로 흐를 때는 알리지 않는다). */
  const picked = ref<number | null>(null)
  const dragged = computed(() => turn.value + dragTurns(dragX.value, radius.value, count))
  const angle = computed(() => -dragged.value * (360 / count))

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
    if (isFocused.value || pointerId !== null) {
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
  onBeforeUnmount(() => {
    stop?.()
    unwatchRelease()
  })

  // 끌기 전에는 포인터를 붙잡지 않아서, 구간 밖에서 손을 떼면 구간에는 알림이 오지 않는다. 그래서 창에서 듣는다.
  // pointercancel 은 세로로 밀어 페이지가 스크롤될 때 브라우저가 보낸다.
  function watchRelease() {
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
  }
  function unwatchRelease() {
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerUp)
  }

  /** 끈 자리에 그대로 둔다. 저절로 흐르지 않는 동작 줄이기에서만 가까운 카드에 맞춘다. */
  function release() {
    turn.value = prefersReducedMotion() ? Math.round(dragged.value) : dragged.value
    pointerId = null
    dragX.value = 0
    isDragging.value = false
    unwatchRelease()
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return
    pointerId = event.pointerId
    startX = event.clientX
    hasDragged = false
    isDrifting.value = false
    watchRelease()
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
