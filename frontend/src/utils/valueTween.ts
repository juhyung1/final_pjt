import { easeOutCubic } from './countUp.ts'

/** 그래프 값 묶음. 바깥 배열은 선(직무)이고 안쪽 배열은 축마다의 값이다. */
export type ValueGrid = number[][]

/** 선과 축의 개수가 같은가. 같아야 이전 모양에서 새 모양으로 이어진다. */
export function isSameShape(a: ValueGrid, b: ValueGrid): boolean {
  return a.length === b.length && a.every((row, i) => row.length === b[i].length)
}

export function isSameValues(a: ValueGrid, b: ValueGrid): boolean {
  return isSameShape(a, b) && a.every((row, i) => row.every((value, j) => value === b[i][j]))
}

export function zeroValues(grid: ValueGrid): ValueGrid {
  return grid.map((row) => row.map(() => 0))
}

/** from 에서 to 로 duration(ms) 동안 가는 중 elapsed(ms) 시점의 값. 끝나면 정확히 to 다. */
export function tweenValues(
  from: ValueGrid,
  to: ValueGrid,
  elapsed: number,
  duration: number,
): ValueGrid {
  if (duration <= 0 || elapsed >= duration) return to
  const t = easeOutCubic(elapsed / duration)
  return to.map((row, i) => row.map((value, j) => from[i][j] + (value - from[i][j]) * t))
}
