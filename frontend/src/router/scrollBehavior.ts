import type { RouterScrollBehavior } from 'vue-router'
import { isMenuChange } from '@/components/layout/navMenus'
import {
  ROUTE_LEAVE_TIMEOUT,
  ROUTE_READY_TIMEOUT,
  SCROLL_RESTORE_TIMEOUT,
  canScrollTo,
  layoutBranch,
  scrollPlan,
  waitsForLeave,
} from '@/utils/scrollRestore'

// 화면 전환(AppLayout 의 RouterView 페이드)이 끝났다는 신호. 이동이 시작될 때마다 새로 만든다.
let ready: Promise<void> = Promise.resolve()
let markReady: () => void = () => {}
// 이전 화면이 빠지고 새 화면이 들어오기 시작했다는 신호(out-in 전환의 before-enter).
let left: Promise<void> = Promise.resolve()
let markLeft: () => void = () => {}

/** 이동이 시작될 때(router.beforeEach) 부른다. */
export function armRouteReady() {
  ready = new Promise<void>((resolve) => {
    markReady = resolve
  })
  left = new Promise<void>((resolve) => {
    markLeft = resolve
  })
}

/** 새 화면이 들어오기 시작할 때(AppLayout <Transition @before-enter>) 부른다. */
export function signalRouteLeft() {
  markLeft()
}

/** 새 화면의 들어오는 전환이 끝났을 때(AppLayout <Transition @after-enter>) 부른다. */
export function signalRouteReady() {
  markLeft()
  markReady()
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** 문서가 top 까지 스크롤될 만큼 길어지길 기다린다(스켈레톤 → 내용). 시간이 넘으면 그냥 돌아간다. */
function waitForHeight(top: number): Promise<void> {
  return new Promise<void>((resolve) => {
    const startedAt = performance.now()
    const check = () => {
      if (
        canScrollTo(document.documentElement.scrollHeight, window.innerHeight, top) ||
        performance.now() - startedAt > SCROLL_RESTORE_TIMEOUT
      ) {
        resolve()
        return
      }
      requestAnimationFrame(check)
    }
    check()
  })
}

/**
 * 랜딩을 새로고침하거나 뒤로 가기로 돌아오면 저장된 위치로 건너뛰지 않고, 맨 위에서 그 자리까지 스크롤해 내려간다.
 * 내려가기 전에 사용자가 먼저 스크롤했거나 다른 화면으로 떠났으면 그대로 둔다. 동작 줄이기에서는 바로 옮긴다(smoothScrollTo).
 */
async function glideToSaved(top: number): Promise<false> {
  const arrival = ready // 이동이 새로 시작되면 바뀐다(armRouteReady)
  window.scrollTo({ top: 0, behavior: 'instant' })
  await Promise.race([ready, sleep(ROUTE_READY_TIMEOUT)])
  await waitForHeight(top)
  // 랜딩에서만 쓰는 코드라 처음 받는 파일에 넣지 않는다
  const { smoothScrollTo } = await import('@/features/welcome/composables/smoothScroll')
  if (arrival !== ready) return false
  if (window.scrollY > 0) return false
  void smoothScrollTo(top)
  return false
}

function headerOffset(): number {
  const header = document.querySelector('header')
  return (header?.getBoundingClientRect().height ?? 0) + 8
}

/**
 * 이동 뒤 스크롤 규칙(scrollPlan). 뒤로·앞으로 가기는 화면 전환과 비동기 내용이 자리 잡은 뒤에 저장된 위치로 돌아가고,
 * #해시 는 상단바(sticky) 높이만큼 비켜 그 요소로 가며, 같은 화면의 쿼리 변경(필터·쪽 번호·목록/달력)은 스크롤을 둔다.
 * 새 화면과 다른 메뉴 탭(등록 ↔ 실시간 공고, 게시판, 마이페이지·설정 탭, 내 실험 ↔ 챌린지)은 맨 위로 간다.
 */
export const scrollBehavior: RouterScrollBehavior = async (to, from, savedPosition) => {
  const plan = scrollPlan(to.path, from.path, to.hash, savedPosition !== null)
  const isTop = plan === 'top' || (plan === 'keep' && isMenuChange(to, from))
  if (plan === 'keep' && !isTop) return false
  if (isTop) {
    // 화면(컴포넌트)이 바뀌면 out-in 전환이 이전 화면을 잠시 남겨 둔다. 그때 바로 맨 위로 올리면 이전 화면이 먼저
    // 위로 올라가는 게 보인다(하단 링크 → 이용약관 등). 이전 화면이 빠진 뒤(before-enter) 올린다.
    // 신호가 오지 않는 이동(처음 열기·갈래 바뀜·같은 컴포넌트)은 바로 올린다(waitsForLeave).
    const shouldWait = waitsForLeave({
      isInitial: from.matched.length === 0,
      sameComponent:
        to.matched.at(-1)?.components?.default === from.matched.at(-1)?.components?.default,
      fromBranch: layoutBranch(from.meta),
      toBranch: layoutBranch(to.meta),
    })
    if (shouldWait) await Promise.race([left, sleep(ROUTE_LEAVE_TIMEOUT)])
    return { left: 0, top: 0 }
  }
  if (plan === 'hash') {
    await Promise.race([ready, sleep(ROUTE_READY_TIMEOUT)])
    return { el: to.hash, top: headerOffset() }
  }
  if (to.meta.layout === 'landing') return glideToSaved(savedPosition?.top ?? 0)
  await Promise.race([ready, sleep(ROUTE_READY_TIMEOUT)])
  await waitForHeight(savedPosition?.top ?? 0)
  // 새로고침한 화면은 맨 위에서 시작한다. 기다리는 사이 사용자가 먼저 내렸으면 되돌리지 않는다
  if (from.matched.length === 0 && window.scrollY > 0) return false
  return savedPosition ?? false
}
