/** 라우트 쿼리 값(문자열 · 문자열 배열 · 없음)에서 첫 문자열만 꺼낸다. 없으면 빈 문자열. */
export function queryRaw(value: string | null | (string | null)[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value
  return typeof first === 'string' ? first : ''
}

/** ?page= 값을 0부터 시작하는 쪽 번호로. 음수·숫자 아님은 0. */
export function parsePage(raw: string): number {
  const n = Number.parseInt(raw, 10)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** 허용한 값 중 하나만 받고 나머지(손으로 고친 주소)는 기본값으로. */
export function parseOneOf<T extends string>(raw: string, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback
}

type Query = Record<string, string | null | (string | null)[]>

/**
 * 쿼리에 key 값을 쓴 새 쿼리를 돌려준다. 값이 기본값(또는 빈 문자열)이면 key 를 지워 주소를 깨끗하게 둔다.
 * resetKeys 에 적은 키(보통 page)는 이 값이 바뀔 때 함께 지운다(필터를 바꾸면 1쪽부터).
 */
export function withQueryValue(
  query: Query,
  key: string,
  serialized: string,
  fallbackSerialized: string,
  resetKeys: readonly string[] = [],
): Query {
  const next: Query = { ...query }
  for (const k of resetKeys) delete next[k]
  if (serialized === '' || serialized === fallbackSerialized) delete next[key]
  else next[key] = serialized
  return next
}
