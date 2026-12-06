// 목록 요청의 size 를 백엔드처럼 검사한다(ExperienceService: 1~50 이 아니면 400 INVALID_PAGE).
// 안 보냈으면 기본값을 쓰고, 정수가 아니거나 범위 밖이면 null 을 돌려준다.
export function parsePageSize(raw, fallback = 20, max = 50) {
  if (raw === undefined || raw === null || raw === '') return fallback
  const size = Number(raw)
  return Number.isInteger(size) && size >= 1 && size <= max ? size : null
}
