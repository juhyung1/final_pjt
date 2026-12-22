// 랜딩 전용 프레임 루프. 스크롤을 읽어 모양을 정하는 코드는 없앴다(첫 화면은 시간 기반으로 재생된다).
// 마무리 입자 글자(모임 시간 계산과 캔버스 그리기)가 requestAnimationFrame 루프 하나를 나눠 쓰고, 구독자가 없으면 루프가 멈춘다.

export interface FrameState {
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
  const state: FrameState = { time: elapsed, dt }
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
