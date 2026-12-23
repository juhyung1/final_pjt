// 새로고침·첫 접속 때 화면 전체를 덮는 로딩(index.html 의 #boot-loading)을 언제 걷을지 정한다.
//
// 전체 로딩이 끝나자마자 스켈레톤이 또 나오면 로딩을 두 번 보는 셈이다. 그래서 앱은 덮개 아래에서 먼저 그려지고,
// 첫 화면의 데이터가 다 온 뒤에 덮개를 걷는다. 스켈레톤은 그다음 화면 안에서 이동하거나 다시 불러올 때 보인다.
// 응답이 아주 느리면 BOOT_MAX_MS 에 걷고, 아직 안 온 자리는 스켈레톤이 이어받는다.

export const BOOT_MIN_MS = 2000 // 애니메이션 한 바퀴(index.html 의 --boot-cycle 과 같다)
export const BOOT_MAX_MS = 8000
export const BOOT_QUIET_MS = 150 // 요청이 끝난 뒤 이어지는 요청이 없는지 지켜보는 시간

const BOOTING_CLASS = 'is-booting'
const POLL_MS = 50
const LEAVE_MS = 250

interface BootState {
  elapsed: number // 로딩이 보이기 시작한 뒤 지난 시간
  isMounted: boolean
  quietFor: number // 기다리는 요청이 없는 채로 지난 시간
  minMs: number
}

/** 덮개를 걷어도 되는지. */
export function canReveal({ elapsed, isMounted, quietFor, minMs }: BootState): boolean {
  if (!isMounted) return false
  if (elapsed >= BOOT_MAX_MS) return true
  return elapsed >= minMs && quietFor >= BOOT_QUIET_MS
}

/**
 * 최소 표시 시간. 움직임 줄이기 설정이면 볼 애니메이션이 없으므로 기다리게 하지 않는다.
 * 가짜 응답(VITE_USE_MOCK)으로 띄운 화면 테스트도 새로고침마다 2초씩 기다리지 않는다. 데이터를 기다리는 동작은 같다.
 */
export function bootMinMs(isMock: boolean, isReducedMotion: boolean): number {
  return isMock || isReducedMotion ? 0 : BOOT_MIN_MS
}

/**
 * 덮개 아래를 Tab·Enter 로 조작하지 못하게 막는다. 덮개는 마우스만 막아 주기 때문이다.
 * 창·둘러보기는 #app 밖(body)에 붙으므로 body 의 자식을 모두 본다. 뒤늦게 붙는 것도 있어 hold 를 거듭 부른다.
 * 막으면서 잃은 초점(열릴 때 초점을 받는 창)은 release 에서 돌려준다.
 */
function blockBehind(cover: HTMLElement) {
  const blocked = new Set<HTMLElement>()
  let focused: HTMLElement | null = null
  return {
    hold() {
      for (const el of document.body.children) {
        if (!(el instanceof HTMLElement) || el === cover || el.inert) continue
        const active = document.activeElement
        if (active instanceof HTMLElement && el.contains(active)) focused = active
        el.inert = true
        blocked.add(el)
      }
    },
    release() {
      for (const el of blocked) el.inert = false
      if (focused?.isConnected) focused.focus({ preventScroll: true })
    },
  }
}

/** 앱을 붙이기 전에 부른다. 돌려준 함수를 앱이 붙은 뒤에 부르면, 조건이 맞을 때 덮개를 걷는다. */
export function startBootLoading(pendingCount: () => number): () => void {
  const cover = document.getElementById('boot-loading')
  if (!cover) return () => {}

  const root = document.documentElement
  root.classList.add(BOOTING_CLASS)
  const behind = blockBehind(cover)
  behind.hold()
  const minMs = bootMinMs(
    import.meta.env.VITE_USE_MOCK === 'true',
    window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const shownAt = performance.getEntriesByType('paint')[0]?.startTime ?? 0

  return () => {
    let quietSince = performance.now()
    const timer = setInterval(() => {
      behind.hold()
      const now = performance.now()
      if (pendingCount() > 0) quietSince = now
      const state = {
        elapsed: Math.max(0, now - shownAt),
        isMounted: true,
        quietFor: now - quietSince,
        minMs,
      }
      if (!canReveal(state)) return
      clearInterval(timer)
      root.classList.remove(BOOTING_CLASS)
      behind.release()
      cover.classList.add('is-leaving')
      setTimeout(() => cover.remove(), LEAVE_MS)
    }, POLL_MS)
  }
}

/** 덮개가 걷히면 run 을 한 번 부른다. 덮개가 없으면 바로 부른다. 돌려준 함수로 기다리기를 그만둔다. */
export function whenBootRevealed(run: () => void): () => void {
  const root = document.documentElement
  if (!root.classList.contains(BOOTING_CLASS)) {
    run()
    return () => {}
  }
  const observer = new MutationObserver(() => {
    if (root.classList.contains(BOOTING_CLASS)) return
    observer.disconnect()
    run()
  })
  observer.observe(root, { attributes: true, attributeFilter: ['class'] })
  return () => observer.disconnect()
}
