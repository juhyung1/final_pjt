/** 쿼리에서 빈 문자열·null·undefined 값은 뺀다(서버에 보내지 않는다). */
export function cleanParams(params: object = {}): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )
}
