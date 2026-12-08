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
