/** 탭 키보드 이동: 좌우 화살표는 순환, Home/End 는 처음·끝. 해당 없는 키는 null. */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  if (count <= 0) return null
  if (key === 'ArrowRight') return (current + 1) % count
  if (key === 'ArrowLeft') return (current - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}
