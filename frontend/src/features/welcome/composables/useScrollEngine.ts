// 랜딩 전용 스크롤 엔진. 화면마다 scroll 리스너를 따로 달지 않고, requestAnimationFrame 루프 하나에서
// 모든 구독자에게 현재 스크롤 값을 나눠 준다. 부드러운 스크롤(관성)도 여기서 켠다.

export interface FrameState {
  /** 현재 window.scrollY */
  y: number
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

const smooth = { on: false, target: 0, current: 0, lastWheel: 0 }

function maxScroll(): number {
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
}

function tick(stamp: number) {
  const dt = lastStamp ? Math.min(0.05, (stamp - lastStamp) / 1000) : 0.016
  lastStamp = stamp
  elapsed += dt

  if (smooth.on) {
    const diff = smooth.target - smooth.current
    if (Math.abs(diff) > 0.1) {
      smooth.current += diff * (1 - Math.exp(-dt * 9))
      window.scrollTo(0, smooth.current)
    }
  }

  const state: FrameState = { y: window.scrollY, vh: window.innerHeight, time: elapsed, dt }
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

/** 섹션이 화면을 지나는 동안의 진행도. 섹션 높이가 뷰포트보다 클 때(sticky 구간) 0~1. */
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

function onWheel(event: WheelEvent) {
  if (event.ctrlKey || event.defaultPrevented) return
  event.preventDefault()
  const unit = event.deltaMode === 1 ? 16 : 1
  smooth.target = Math.min(maxScroll(), Math.max(0, smooth.target + event.deltaY * unit))
  smooth.lastWheel = performance.now()
}

// 키보드·스크롤바·앵커 이동처럼 우리가 만든 스크롤이 아닐 때는 목표값을 실제 위치에 맞춘다.
function onNativeScroll() {
  if (Math.abs(window.scrollY - smooth.current) < 3) return
  if (performance.now() - smooth.lastWheel < 160) return
  smooth.current = window.scrollY
  smooth.target = window.scrollY
}

/** 마우스 휠에 관성을 준다. 터치 기기·동작 줄이기 설정에서는 켜지 않는다. 돌려받은 함수로 끈다. */
export function enableSmoothScroll(): () => void {
  const coarse = window.matchMedia('(pointer: coarse)').matches
  if (coarse || prefersReducedMotion()) return () => {}
  smooth.on = true
  smooth.current = window.scrollY
  smooth.target = window.scrollY
  window.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('scroll', onNativeScroll, { passive: true })
  const stop = subscribeFrame(() => {})
  return () => {
    smooth.on = false
    window.removeEventListener('wheel', onWheel)
    window.removeEventListener('scroll', onNativeScroll)
    stop()
  }
}

/** 해당 id 의 요소로 이동. 부드러운 스크롤이 켜져 있으면 같은 관성으로 움직인다. */
export function scrollToElement(id: string, offset = 0): void {
  const el = document.getElementById(id)
  if (!el) return
  const y = Math.min(maxScroll(), Math.max(0, el.getBoundingClientRect().top + window.scrollY + offset))
  if (smooth.on) smooth.target = y
  else window.scrollTo({ top: y, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}
