import { computed, ref } from 'vue'
import {
  DEFAULT_PANEL_SIZE,
  clampPanelSize,
  dragPanelSize,
  panelKeyMove,
  panelSizeStyle,
  parsePanelSize,
  type PanelSize,
} from '../assistantSize'

// 챗봇 패널 크기. 닫았다 열거나 새로고침해도 같은 크기로 열리게 이 브라우저(localStorage)에 기억한다.
// 저장소를 못 쓰면(사생활 보호 창 등) 이번 방문 동안만 메모리에 둔다.
const STORAGE_KEY = 'fitroute:assistant-size'

function load(): PanelSize {
  try {
    return parsePanelSize(localStorage.getItem(STORAGE_KEY)) ?? { ...DEFAULT_PANEL_SIZE }
  } catch {
    return { ...DEFAULT_PANEL_SIZE }
  }
}

const size = ref<PanelSize>(load())
const viewport = (): PanelSize => ({ width: window.innerWidth, height: window.innerHeight })

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(size.value))
  } catch {
    // 저장하지 못해도 이번 방문에서는 바꾼 크기를 쓴다
  }
}

export function useAssistantSize() {
  let drag: { x: number; y: number; size: PanelSize } | null = null

  function startDrag(event: PointerEvent) {
    if (event.button !== 0 || !(event.currentTarget instanceof HTMLElement)) return
    // 포인터를 붙잡아 두면 빠르게 끌어 모서리를 벗어나도 계속 따라온다
    event.currentTarget.setPointerCapture(event.pointerId)
    drag = {
      x: event.clientX,
      y: event.clientY,
      size: clampPanelSize(size.value, viewport()),
    }
  }

  function moveDrag(event: PointerEvent) {
    if (!drag) return
    size.value = dragPanelSize(
      drag.size,
      event.clientX - drag.x,
      event.clientY - drag.y,
      viewport(),
    )
  }

  function endDrag() {
    if (!drag) return
    drag = null
    save()
  }

  /** 끌지 못하는 사람을 위한 방향키 조절(WCAG 2.5.7) */
  function resizeByKey(event: KeyboardEvent) {
    const move = panelKeyMove(event.key)
    if (!move) return
    event.preventDefault()
    size.value = dragPanelSize(clampPanelSize(size.value, viewport()), move.dx, move.dy, viewport())
    save()
  }

  function resetSize() {
    size.value = { ...DEFAULT_PANEL_SIZE }
    save()
  }

  return {
    sizeStyle: computed(() => panelSizeStyle(size.value)),
    startDrag,
    moveDrag,
    endDrag,
    resizeByKey,
    resetSize,
  }
}
