/**
 * 서버의 LocalDateTime("2026-12-23T10:00:00")은 시간대 표시가 없는 서울 시각이다. 그대로 읽으면 브라우저 시간대로 풀려
 * 한국 밖에서는 몇 시간씩 어긋난다. 시간대가 없을 때만 +09:00 을 붙인다.
 */
export function withSeoulOffset(value: string): string {
  return /(Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}+09:00`
}
