/** 레이더 그래프의 점 계산. 0번 축이 위(12시)이고 시계 방향이다. value 는 0~1. */
export function radarPoint(index: number, count: number, value: number, radius: number) {
  const angle = (Math.PI * 2 * index) / count - Math.PI / 2
  const r = radius * Math.min(1, Math.max(0, value))
  return { x: Math.cos(angle) * r, y: Math.sin(angle) * r }
}

/** 값 목록을 <polygon points> 글자로 바꾼다. */
export function radarPolygon(values: number[], radius: number): string {
  return values
    .map((value, i) => radarPoint(i, values.length, value, radius))
    .map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ')
}
