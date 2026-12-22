// 랜딩 전용 프레임 루프. 선언문·챕터·실린더(스크롤 진행도)와 마무리 입자 글자가 requestAnimationFrame 루프 하나를 나눠 쓰고,
// 구독자가 없으면 루프가 멈춘다. 휠을 가로채는 부드러운 스크롤은 쓰지 않는다(브라우저 기본 스크롤).

export interface FrameState {
  /** 뷰포트 높이 */
  vh: number
  /** 시작 후 경과 시간(초) */
  time: number
  /** 지난 프레임과의 간격(초, 최대 0.05) */
  dt: number
}

type FrameListener = (state: FrameState) => void

const listeners = new Set<FrameListener>()
let rafId = 0
let lastStamp = 0
let elapsed = 0

function tick(stamp: number) {
  const dt = lastStamp ? Math.min(0.05, (stamp - lastStamp) / 1000) : 0.016
  lastStamp = stamp
  elapsed += dt
  const state: FrameState = { vh: window.innerHeight, time: elapsed, dt }
  listeners.forEach((listener) => listener(state))
  rafId = requestAnimationFrame(tick)
}

export function subscribeFrame(listener: FrameListener): () => void {
  listeners.add(listener)
  if (!rafId) {
    lastStamp = 0
    rafId = requestAnimationFrame(tick)
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size && rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }
}

/** 섹션이 화면에 고정(sticky)된 동안의 진행도. 섹션 높이가 뷰포트보다 클 때 0~1. */
export function pinnedProgress(el: HTMLElement, vh: number): number {
  const rect = el.getBoundingClientRect()
  const total = rect.height - vh
  if (total <= 0) return 0
  return Math.min(1, Math.max(0, -rect.top / total))
}

/** 섹션이 화면 아래에서 들어와 위로 나갈 때까지의 진행도(0 = 막 보이기 시작, 1 = 완전히 지나감). */
export function passProgress(el: HTMLElement, vh: number): number {
  const rect = el.getBoundingClientRect()
  return Math.min(1, Math.max(0, (vh - rect.top) / (vh + rect.height)))
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** 해당 id 의 요소로 이동. 고정 헤더에 가리지 않게 헤더 높이만큼 위에서 멈춘다(CSS scroll-margin-top). */
export function scrollToElement(id: string): void {
  document.getElementById(id)?.scrollIntoView({
    behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    block: 'start',
  })
}
