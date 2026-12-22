import { easeInOut, scrollSeconds } from '../utils/scroll'
import { prefersReducedMotion, subscribeFrame } from './useScrollEngine'

// 랜딩에서 자리를 옮길 때(새로고침·뒤로 가기로 읽던 자리에 돌아올 때, 헤더 메뉴·로고) 손으로 스크롤하듯 천천히 움직인다. 브라우저 기본 smooth 는 거리와 상관없이 빨리 끝나 "휙" 지나간다.
// 옮기는 도중에 휠·터치·키를 쓰거나 브라우저의 뒤로·앞으로 가기를 누르면(popstate) 바로 멈추고 사용자에게 넘긴다. 휠 스크롤 자체는 건드리지 않는다. 동작 줄이기에서는 바로 옮긴다.

const CANCEL_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown', 'popstate'] as const

let cancel: (() => void) | null = null

/** top 위치까지 스크롤한다. 끝까지 갔으면 true, 도중에 멈췄으면 false. maxSeconds 로 걸리는 시간의 상한을 줄일 수 있다. */
export function smoothScrollTo(top: number, maxSeconds?: number): Promise<boolean> {
  cancel?.()
  const from = window.scrollY
  const max = document.documentElement.scrollHeight - window.innerHeight
  const distance = Math.min(max, Math.max(0, top)) - from
  const move = (y: number) => window.scrollTo({ top: y, behavior: 'instant' })
  if (prefersReducedMotion() || Math.abs(distance) < 1) {
    move(from + distance)
    return Promise.resolve(true)
  }
  const seconds = scrollSeconds(distance, window.innerHeight, maxSeconds)
  return new Promise((resolve) => {
    let since = 0
    const finish = (done: boolean) => {
      stop()
      CANCEL_EVENTS.forEach((name) => window.removeEventListener(name, onCancel))
      cancel = null
      resolve(done)
    }
    const onCancel = () => finish(false)
    const stop = subscribeFrame(({ dt }) => {
      since += dt
      move(from + distance * easeInOut(since / seconds))
      if (since >= seconds) finish(true)
    })
    CANCEL_EVENTS.forEach((name) => window.addEventListener(name, onCancel, { passive: true }))
    cancel = onCancel
  })
}

/** 해당 id 의 요소로 옮긴다. CSS scroll-margin-top 이 있으면 그만큼 위에서 멈춘다. */
export function scrollToElement(id: string): void {
  const el = document.getElementById(id)
  if (!el) return
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0
  void smoothScrollTo(el.getBoundingClientRect().top + window.scrollY - margin)
}
