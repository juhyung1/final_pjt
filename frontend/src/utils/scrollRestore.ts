/** 저장된 스크롤 위치를 복원하려고 내용이 자리 잡길 기다리는 최대 시간(ms). 넘으면 있는 대로 복원한다. */
export const SCROLL_RESTORE_TIMEOUT = 1500
/** 화면 전환(페이드) 신호를 기다리는 최대 시간(ms). 같은 컴포넌트로 바뀌어 전환이 없을 때를 위한 안전 장치. */
export const ROUTE_READY_TIMEOUT = 600
/** 이전 화면이 빠지길(before-enter) 기다리는 최대 시간(ms). 신호가 오는 이동(waitsForLeave)만 기다리므로 느린 환경(CI)에서도 이전 화면이 먼저 올라가지 않게 넉넉히 둔다. */
export const ROUTE_LEAVE_TIMEOUT = 2000

/** 실험실의 두 탭 주소. 화면 하나(LabView)를 같이 써서 사이를 오가는 것은 같은 화면 안의 이동이다. */
const LAB_PATHS = ['/experiments', '/experiments/challenges']

/** 문서가 top 까지 스크롤할 만큼 길어졌는지. (스켈레톤이 실제 내용으로 바뀌어 높이가 늘었는지 본다) */
export function canScrollTo(scrollHeight: number, viewportHeight: number, top: number): boolean {
  return scrollHeight - viewportHeight >= top
}

/**
 * 이동 뒤 스크롤을 건드릴지 정한다.
 *  - 'restore'  뒤로·앞으로 가기로 저장된 위치가 있다
 *  - 'hash'     #해시 가 있다(#token=… 처럼 '=' 이 든 값은 화면 속 위치가 아니라 넘긴 값이라 뺀다)
 *  - 'keep'     같은 화면에서 쿼리만 바뀌었거나(필터·페이지·탭) 실험실 탭을 옮겼다: 읽던 자리를 유지한다.
 *               다만 메뉴 탭이 바뀐 이동은 scrollBehavior 가 맨 위로 올린다
 *  - 'top'      그 밖의 새 화면: 맨 위로
 */
export function scrollPlan(
  toPath: string,
  fromPath: string,
  hash: string,
  hasSaved: boolean,
): 'restore' | 'hash' | 'keep' | 'top' {
  if (hasSaved) return 'restore'
  if (hash && !hash.includes('=')) return 'hash'
  if (toPath === fromPath) return 'keep'
  if (LAB_PATHS.includes(toPath) && LAB_PATHS.includes(fromPath)) return 'keep'
  return 'top'
}

/** AppLayout 이 화면을 그리는 갈래. 갈래마다 RouterView·Transition 이 따로 있다. */
export type LayoutBranch = 'landing' | 'auth' | 'bleed' | 'main'

export function layoutBranch(meta: Record<PropertyKey, unknown>): LayoutBranch {
  if (meta.layout === 'landing') return 'landing'
  if (meta.layout === 'auth') return 'auth'
  return meta.bleed === true ? 'bleed' : 'main'
}

/**
 * 'top' 이동에서 이전 화면이 빠지길(out-in 전환의 before-enter) 기다릴지.
 * 같은 갈래 안에서 화면 컴포넌트가 바뀔 때만 이전 화면이 잠시 남는다. 앱을 처음 열 때(이전 화면 없음),
 * 갈래가 바뀔 때(이전 갈래는 바로 사라지고 새 갈래는 전환 없이 그려진다), 같은 컴포넌트일 때는 신호가 오지 않으므로
 * 기다리지 않는다. 기다리면 시간 제한(ROUTE_READY_TIMEOUT)만큼 늦게 맨 위로 올라가, 그 사이 내린 스크롤이 되돌려진다.
 */
export function waitsForLeave(input: {
  isInitial: boolean
  sameComponent: boolean
  fromBranch: LayoutBranch
  toBranch: LayoutBranch
}): boolean {
  return !input.isInitial && !input.sameComponent && input.fromBranch === input.toBranch
}

interface Place {
  path: string
  meta: Record<PropertyKey, unknown>
  matched: readonly unknown[]
}

/**
 * 화면이 넘어가는 이동인지. 이런 이동에만 화면 전환을 넣는다.
 * 처음 열기, 쿼리·해시만 바뀌는 이동(탭·필터·쪽 넘김)과 실험실 탭, 첫 화면·로그인을 오가는 이동은 아니다.
 */
export function isPageMove(to: Place, from: Place): boolean {
  if (from.matched.length === 0) return false
  if (scrollPlan(to.path, from.path, '', false) === 'keep') return false
  return [to, from].every(({ meta }) => ['main', 'bleed'].includes(layoutBranch(meta)))
}
