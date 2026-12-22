/** 전체 건수와 쪽 크기로 마지막 쪽 번호(0부터)를 구한다. 건수가 0이어도 0. */
export function lastMentorPage(total: number, size: number): number {
  if (size <= 0) return 0
  return Math.max(0, Math.ceil(total / size) - 1)
}
