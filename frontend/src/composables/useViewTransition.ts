import { ref } from 'vue'

/**
 * 목록 카드 → 상세로 갈 때 제목이 이어지는 화면 전환(View Transitions API). 카드의 제목(h2)과 상세의 제목(h1)에 같은
 * view-transition-name 을 주면 브라우저가 둘 사이를 이어서 움직인다. 지원하지 않거나 움직임 줄이기 설정이면 아무것도 하지 않고
 * 기존 화면 전환(AppLayout 의 페이드)이 그대로 쓰인다. 지원할 때는 페이드를 끈다(isViewTransitioning). 이름은 같은 화면에 하나뿐이어야 하므로
 * 카드에는 누른 카드에만 붙이고(markViewTransition), 상세 제목에는 항상 붙인다(viewTransitionName).
 * 라우터가 beforeResolve 에서 startViewTransitionFor, afterEach 에서 finishRouteRender 를 부른다(router/index.ts).
 */
const PENDING_TTL_MS = 1000
const RENDER_WAIT_MS = 600

export const isViewTransitioning = ref(false)

interface Pending {
  name: string
  routeName: string
  at: number
}
let pending: Pending | null = null
let renderDone: (() => void) | null = null
let waitName = ''

/** 같은 화면에 두 번 나오지 않는 이름이어야 한다. id 의 특수문자는 CSS 이름에 쓸 수 있게 바꾼다. */
export function viewTransitionName(kind: 'posting' | 'experiment', id: string | number): string {
  return `${kind}-title-${String(id).replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

function canTransition(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** 카드를 눌렀을 때 그 카드(또는 그 안의 링크)의 제목 h1·h2 에 이름을 붙이고, routeName 으로 가는 이동에서만 전환을 쓰겠다고 적어 둔다. */
export function markViewTransition(from: Element | null, name: string, routeName: string) {
  if (!canTransition()) return
  const title = from?.closest('h1, h2') ?? from?.querySelector('h1, h2')
  if (!(title instanceof HTMLElement)) return
  title.style.viewTransitionName = name
  pending = { name, routeName, at: Date.now() }
}

/** 라우터 beforeResolve 용. 전환을 시작하고, 브라우저가 이전 화면을 찍은 뒤에 풀리는 Promise 를 돌려준다(그때 화면이 바뀐다). */
export function startViewTransitionFor(toRouteName: unknown): Promise<void> | undefined {
  const current = pending
  pending = null
  if (!current || current.routeName !== toRouteName || Date.now() - current.at > PENDING_TTL_MS)
    return undefined
  if (!canTransition()) return undefined

  return new Promise<void>((resolve) => {
    isViewTransitioning.value = true
    const transition = document.startViewTransition(() => {
      resolve()
      // 새 화면의 제목이 그려질 때까지 기다렸다가(또는 시간 제한) 새 화면을 찍게 한다
      return new Promise<void>((done) => {
        renderDone = done
        setTimeout(done, RENDER_WAIT_MS)
      })
    })
    void transition.finished.finally(() => {
      isViewTransitioning.value = false
      renderDone = null
    })
    waitName = current.name
  })
}

/** 라우터 afterEach 용. 새 화면에서 같은 이름의 제목(data-vt-name)이 나타나면 전환의 "새 화면" 쪽을 찍게 한다. */
export function finishRouteRender() {
  pending = null
  const done = renderDone
  if (!done) return
  const name = waitName
  const has = () => document.querySelector(`[data-vt-name="${name}"]`) !== null
  if (has()) {
    queueMicrotask(done)
    return
  }
  const observer = new MutationObserver(() => {
    if (!has()) return
    observer.disconnect()
    done()
  })
  observer.observe(document.body, { childList: true, subtree: true })
  setTimeout(() => observer.disconnect(), RENDER_WAIT_MS)
}
