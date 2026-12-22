/** 눌린 탭 한 칸의 위치와 크기(컨테이너 안쪽 기준, px). */
export interface TabRect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * 눌린 탭 밑에 깔리는 표시 막대의 인라인 스타일. 위치는 translate(transform)로, 크기는 width·height 로 준다.
 * 눌린 탭을 못 찾았으면(null) 막대를 숨긴다.
 */
export function tabIndicatorStyle(rect: TabRect | null): Record<string, string> {
  if (rect === null) return { display: 'none' }
  return {
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    transform: `translate(${rect.x}px, ${rect.y}px)`,
  }
}

/** getBoundingClientRect 가 돌려주는 상자 중 쓰는 값만 */
export interface BoundsLike {
  left: number
  top: number
  width: number
  height: number
}

// 소수 둘째 자리에서 내림한다. 올림·반올림하면 막대가 컨테이너 끝을 1px 넘어 가로 스크롤바가 생긴다.
const floorPx = (value: number) => Math.floor(value * 100) / 100

/**
 * 눌린 탭의 위치·크기를 컨테이너 안쪽 기준으로 잰다. offsetLeft·offsetWidth 는 정수로 반올림돼
 * 마지막 탭이 눌렸을 때 막대 오른쪽 끝이 컨테이너를 넘어 가로 스크롤바를 만들었다. 소수 그대로 재고 내림해 넘침을 없앤다.
 * absolute 막대는 컨테이너의 테두리 안쪽(padding box)을 기준으로 놓이는데 getBoundingClientRect 는 바깥 테두리부터 재므로,
 * 테두리가 있는 컨테이너(BaseToggleGroup 의 1px)는 border(= clientLeft·clientTop)를 빼야 막대가 1px 밀리지 않는다.
 */
export function tabRectFromBounds(
  tab: BoundsLike,
  box: BoundsLike,
  scroll: { left: number; top: number } = { left: 0, top: 0 },
  border: { left: number; top: number } = { left: 0, top: 0 },
): TabRect {
  return {
    x: floorPx(tab.left - box.left - border.left + scroll.left),
    y: floorPx(tab.top - box.top - border.top + scroll.top),
    width: floorPx(tab.width),
    height: floorPx(tab.height),
  }
}

/** ResizeObserver 중 쓰는 두 동작만 */
export interface SizeObserver<T> {
  observe(target: T): void
  unobserve(target: T): void
}

/**
 * 지켜보는 탭 목록을 지금 화면의 탭에 맞춘다. 새 탭만 observe 하고 사라진 탭만 unobserve 한다
 * (이미 지켜보는 탭을 다시 observe 하면 콜백이 또 불려 재측정이 끝없이 돈다). 바뀐 것이 있으면 true.
 */
export function syncObserved<T>(observer: SizeObserver<T>, observed: Set<T>, next: Iterable<T>) {
  const current = new Set(next)
  let isChanged = false
  for (const target of observed) {
    if (current.has(target)) continue
    observer.unobserve(target)
    observed.delete(target)
    isChanged = true
  }
  for (const target of current) {
    if (observed.has(target)) continue
    observer.observe(target)
    observed.add(target)
    isChanged = true
  }
  return isChanged
}
