// 코치마크 안내(둘러보기)의 순수 로직. DOM·Vue 에 기대지 않아서 node:test 로 바로 검증한다.

export interface TourStep {
  /** 화면 안에서 안내할 요소를 찾는 CSS 선택자(주로 [data-tour="..."]) */
  selector: string
  title: string
  body: string
}

export interface Rect {
  top: number
  left: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

export type Placement = 'top' | 'bottom'

/** 저장 키에 버전을 붙여 두면, 안내 내용을 크게 바꿀 때 v2 로 올려서 모두에게 다시 보여 줄 수 있다. */
export const TOUR_STORAGE_PREFIX = 'fitroute:tour:v1:'

/** 온보딩 다시 보기: 홈으로 가며 이 쿼리를 붙이면 본 여부와 상관없이 홈 안내를 연다(useCoachTour 가 열고 쿼리를 지운다). */
export const TOUR_REPLAY_QUERY = 'tour'
export const TOUR_REPLAY_VALUE = 'replay'
export const TOUR_REPLAY_ROUTE = { name: 'Home', query: { [TOUR_REPLAY_QUERY]: TOUR_REPLAY_VALUE } }

export function tourStorageKey(pageKey: string): string {
  return `${TOUR_STORAGE_PREFIX}${pageKey}`
}

type ReadableStorage = Pick<Storage, 'getItem'>
type WritableStorage = Pick<Storage, 'setItem'>

/** 이 화면의 안내를 이미 봤는지. 저장소를 못 쓰는 환경(사생활 보호 모드 등)은 "안 봄"으로 본다. */
export function hasSeenTour(storage: ReadableStorage | null, pageKey: string): boolean {
  try {
    return storage?.getItem(tourStorageKey(pageKey)) === '1'
  } catch {
    return false
  }
}

export function markTourSeen(storage: WritableStorage | null, pageKey: string): void {
  try {
    storage?.setItem(tourStorageKey(pageKey), '1')
  } catch {
    // 저장하지 못하면 이번 방문 동안만 다시 안 뜬다(호출한 쪽이 메모리에도 기록한다).
  }
}

/** 온보딩(홈 둘러보기)의 브라우저 캐시 키 이름. 계정마다 따로 둬서, 같은 브라우저의 다른 계정이 본 것으로 잘못 읽지 않는다. */
export function onboardingCacheKey(userId: number): string {
  return `Home:u${userId}`
}

/**
 * 온보딩을 이미 본 것으로 볼지. 기준은 계정(서버의 onboardingSeen)이고, 브라우저 캐시는 저장 요청이 실패했을 때 같은 브라우저에서
 * 다시 안 뜨게 하는 보조다. 서버가 값을 안 주면(옛 서버, undefined) "모름"이라 자동으로 열지 않는다. force(다시 보기)는 항상 "안 봄"이다.
 */
export function isOnboardingSeen(input: {
  serverSeen: boolean | undefined
  cachedSeen: boolean
  force?: boolean
}): boolean {
  if (input.force) return false
  return input.serverSeen !== false || input.cachedSeen
}

/** 메뉴를 짚는 단계인지. 좁은 화면에서는 전체 메뉴를 펼쳐야 그 대상이 생긴다. */
export function isMenuSelector(selector: string): boolean {
  return selector.startsWith('[data-tour="menu-')
}

/** 처음 방문한 화면에서만 자동으로 연다. 단계가 없는 화면은 열지 않는다. */
export function shouldAutoShow(seen: boolean, availableCount: number): boolean {
  return !seen && availableCount > 0
}

/**
 * 자동으로 열 때를 정한다. 일부 요소(분석 기간·경험 목록 등)는 데이터가 온 뒤에 생기므로,
 * 모든 단계의 요소가 준비되면 바로 열고, 아니면 기다리다가 마지막 시도에서 있는 것만으로 연다.
 */
export function shouldOpenNow(
  seen: boolean,
  availableCount: number,
  totalCount: number,
  lastTry: boolean,
): boolean {
  if (!shouldAutoShow(seen, availableCount)) return false
  return availableCount >= totalCount || lastTry
}

export type AutoStartDecision = 'open' | 'wait' | 'stop'

/**
 * 자동 시작 한 번의 판단. 이미 봤거나 단계가 없거나 둘러보기가 이미 열려 있으면 멈춘다(stop).
 * aria-modal 대화상자가 열려 있으면 포커스를 가져가면 안 되므로 시도 횟수를 쓰지 않고 기다린다(wait).
 * 그 밖에는 shouldOpenNow 로 열거나, 시도가 남았으면 기다린다.
 */
export function decideAutoStart(input: {
  seen: boolean
  tourActive: boolean
  modalOpen: boolean
  availableCount: number
  totalCount: number
  tries: number
  maxTries: number
}): AutoStartDecision {
  const { seen, tourActive, modalOpen, availableCount, totalCount, tries, maxTries } = input
  if (seen || tourActive || totalCount === 0) return 'stop'
  if (modalOpen) return 'wait'
  if (shouldOpenNow(seen, availableCount, totalCount, tries >= maxTries)) return 'open'
  return tries < maxTries ? 'wait' : 'stop'
}

/**
 * 다음/이전으로 갈 단계의 위치. 둘러보는 도중 사라진 요소(예: 탭 전환으로 없어진 검색창)는 건너뛴다.
 * 갈 곳이 없으면 -1.
 */
export function nextPresentIndex(
  steps: readonly TourStep[],
  from: number,
  direction: 1 | -1,
  exists: (selector: string) => boolean,
): number {
  for (let i = from + direction; i >= 0 && i < steps.length; i += direction) {
    if (exists(steps[i].selector)) return i
  }
  return -1
}

/** 화면에 실제로 있는 요소의 단계만 남긴다(없는 요소는 건너뛴다). */
export function availableSteps(
  steps: readonly TourStep[],
  exists: (selector: string) => boolean,
): TourStep[] {
  return steps.filter((step) => exists(step.selector))
}

export function clampIndex(index: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(Math.max(index, 0), total - 1)
}

export function stepLabel(index: number, total: number): string {
  return `${clampIndex(index, total) + 1} / ${total}`
}

export interface TooltipPosition {
  top: number
  left: number
  placement: Placement
}

/**
 * 말풍선 위치. 요소 아래에 두고, 아래 공간이 모자라면 위로 뒤집는다. 둘 다 모자라면 화면 안쪽으로 눌러 넣는다.
 * 가로는 요소 가운데에 맞추되 화면 가장자리(margin)를 넘지 않게 한다(390px 폭에서도 안 잘린다).
 */
export function computeTooltipPosition(
  target: Rect,
  tip: Size,
  viewport: Size,
  gap = 12,
  margin = 8,
): TooltipPosition {
  const below = viewport.height - (target.top + target.height) - gap
  const above = target.top - gap
  let placement: Placement = 'bottom'
  if (below < tip.height && above >= tip.height) placement = 'top'
  else if (below < tip.height && above > below) placement = 'top'

  const rawTop =
    placement === 'bottom' ? target.top + target.height + gap : target.top - gap - tip.height
  const maxTop = Math.max(margin, viewport.height - tip.height - margin)
  const top = Math.min(Math.max(rawTop, margin), maxTop)

  const rawLeft = target.left + target.width / 2 - tip.width / 2
  const maxLeft = Math.max(margin, viewport.width - tip.width - margin)
  const left = Math.min(Math.max(rawLeft, margin), maxLeft)
  return { top, left, placement }
}

/** 말풍선 폭: 기본 320px, 좁은 화면은 양옆 여백을 뺀 폭. */
export function tooltipWidth(viewportWidth: number, preferred = 320, margin = 8): number {
  return Math.max(0, Math.min(preferred, viewportWidth - margin * 2))
}
