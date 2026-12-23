import { ref } from 'vue'
import type { RouteLocationNormalized } from 'vue-router'
import { isPageMove } from '@/utils/scrollRestore'

/**
 * 화면 이동 전환(View Transitions API). 앱 안에서 화면이 바뀌면 이전 화면이 새 화면으로 겹쳐 바뀌고 본문만 살짝 올라온다(main.css 의 is-page-moving).
 * 상단바·왼쪽 메뉴는 두 화면에서 같은 그림이라 가만히 있는 것처럼 보인다. 목록 카드에서 상세로 갈 때는 여기에 더해 제목이 이어진다:
 * 카드의 제목(h2)과 상세의 제목(h1)에 같은 view-transition-name 을 준다. 이름은 같은 화면에 하나뿐이어야 하므로 카드에는 누른 카드에만
 * 붙이고(markViewTransition), 상세 제목에는 항상 붙인다(viewTransitionName).
 *
 * 브라우저는 startViewTransition 의 콜백이 끝날 때까지 이전 화면을 멈춰 두고 새 그림을 그리지 않는다. 그래서 데이터는 기다리지 않는다.
 * 제목이 이어지는 이동만 제목을 아주 잠깐(TITLE_WAIT_MS) 기다린다. 데이터가 늦으면 전환이 끝난 뒤 스켈레톤이 보인다.
 * 지원하지 않거나 움직임 줄이기 설정이면 아무것도 하지 않고 기존 페이드(AppLayout 의 page)가 그대로 쓰인다.
 * 라우터가 beforeResolve 에서 startPageTransition, afterEach 에서 finishRouteRender 를 부른다(router/index.ts).
 */
const PENDING_TTL_MS = 1000
export const TITLE_WAIT_MS = 150
const MOVING_CLASS = 'is-page-moving'

/** 전환이 도는 동안 true. 이때는 Vue 의 전환(페이드)을 끈다. 화면이 멈춘 동안에는 CSS 전환이 끝나지 않기 때문이다. */
export const isViewTransitioning = ref(false)

interface Pending {
  name: string
  routeName: string
  at: number
}
let pending: Pending | null = null

interface Move {
  to: RouteLocationNormalized
  /** 이어질 제목 이름. 없으면 '' */
  titleName: string
  /** 새 화면을 찍어도 된다고 브라우저에 알린다 */
  done: () => void
}
/** 지금 도는 전환. 빨리 여러 번 이동하면 마지막 것만 남는다 */
let current: Move | null = null

/** 같은 화면에 두 번 나오지 않는 이름이어야 한다. id 의 특수문자는 CSS 이름에 쓸 수 있게 바꾼다. */
export function viewTransitionName(kind: 'posting' | 'experiment', id: string | number): string {
  return `${kind}-title-${String(id).replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

function canTransition(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function' &&
    document.visibilityState === 'visible' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** 카드를 눌렀을 때 그 카드(또는 그 안의 링크)의 제목 h1·h2 에 이름을 붙이고, routeName 으로 가는 이동에서 제목을 잇겠다고 적어 둔다. */
export function markViewTransition(from: Element | null, name: string, routeName: string) {
  if (!canTransition()) return
  const title = from?.closest('h1, h2') ?? from?.querySelector('h1, h2')
  if (!(title instanceof HTMLElement)) return
  title.style.viewTransitionName = name
  pending = { name, routeName, at: Date.now() }
}

function takeTitleName(routeName: unknown): string {
  const marked = pending
  pending = null
  if (!marked || marked.routeName !== routeName) return ''
  return Date.now() - marked.at > PENDING_TTL_MS ? '' : marked.name
}

/** 라우터 beforeResolve 용. 전환을 시작하고, 브라우저가 이전 화면을 찍은 뒤에 풀리는 Promise 를 돌려준다(그때 화면이 바뀐다). */
export function startPageTransition(
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
): Promise<void> | undefined {
  const titleName = takeTitleName(to.name)
  if (!isPageMove(to, from) || !canTransition()) return undefined

  return new Promise<void>((resolve) => {
    const root = document.documentElement
    const move: Move = { to, titleName, done: () => {} }
    current?.done() // 앞 이동은 밀려났으니 새 화면을 기다리지 않고 끝낸다
    current = move
    isViewTransitioning.value = true
    root.classList.remove(MOVING_CLASS) // 앞 전환이 도는 중이면 본문 움직임을 처음부터 다시 시작한다
    const transition = document.startViewTransition(() => {
      resolve()
      if (current !== move) return Promise.resolve() // 시작하기 전에 다음 이동에 밀려났다. 끝내 줄 곳이 없으니 바로 끝낸다
      root.classList.add(MOVING_CLASS)
      return new Promise<void>((done) => {
        move.done = done
      })
    })
    // 빨리 여러 번 이동하면 앞 전환은 건너뛰어지고 ready 가 거절된다. 정상 동작이라 오류로 남기지 않는다
    transition.ready.catch(() => {})
    void transition.finished.finally(() => {
      if (current !== move) return
      current = null
      isViewTransitioning.value = false
      root.classList.remove(MOVING_CLASS)
    })
  })
}

function waitForTitle(name: string, done: () => void) {
  const has = () => document.querySelector(`[data-vt-name="${name}"]`) !== null
  if (has()) return done()
  const finish = () => {
    observer.disconnect()
    clearTimeout(timer)
    done()
  }
  const observer = new MutationObserver(() => {
    if (has()) finish()
  })
  observer.observe(document.body, { childList: true, subtree: true })
  const timer = setTimeout(finish, TITLE_WAIT_MS)
}

/** 라우터 afterEach 용. 새 화면이 그려지면(제목이 이어지는 이동은 제목까지) 전환의 "새 화면" 쪽을 찍게 한다. 취소된 이동도 여기서 끝낸다. */
export function finishRouteRender(to: RouteLocationNormalized) {
  const move = current
  if (move?.to !== to) return
  // Vue 의 그리기와 스크롤 이동은 모두 마이크로태스크라서 다음 태스크면 끝나 있다
  setTimeout(() => {
    if (move.titleName) waitForTitle(move.titleName, move.done)
    else move.done()
  }, 0)
}
