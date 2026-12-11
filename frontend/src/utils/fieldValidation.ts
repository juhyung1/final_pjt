// 입력칸 오류를 "언제 보여 줄지"만 정하는 순수 규칙. 검증 규칙 자체는 api/*.ts 의 validateXxx 가 갖고 있다.
// 규칙: 칸을 벗어나면(blur) 그 칸의 오류만 보이고, 오류가 보이는 칸은 값이 바뀔 때마다 다시 검사해 고치는 즉시 사라진다.
// 제출 시도는 각 폼이 전체 오류를 한 번에 채우므로 별도 "건드림" 표시가 필요 없다.

export type FieldErrorMap = Record<string, string | undefined>

/** 칸을 벗어났을 때: 최신 검증 결과 중 그 칸의 오류만 반영한다. 다른 칸 오류는 건드리지 않는다. */
export function applyBlurError<E extends FieldErrorMap>(
  current: E,
  fresh: FieldErrorMap,
  field: string,
): E {
  const next = fresh[field] ?? ''
  if ((current[field] ?? '') === next) return current
  return { ...current, [field]: next }
}

/**
 * 값이 바뀐 칸들 중 이미 오류가 보이는 칸만 다시 검사한 결과를 반영한다.
 * 오류가 없는 칸은 그대로 둔다(타이핑 도중 새 오류가 튀지 않게). 바뀐 게 없으면 같은 객체를 돌려준다.
 */
export function refreshShownErrors<E extends FieldErrorMap>(
  current: E,
  fresh: FieldErrorMap,
  changedFields: readonly string[],
): E {
  let next = current
  for (const field of changedFields) {
    if (!current[field]) continue
    const value = fresh[field] ?? ''
    if (value === current[field]) continue
    if (next === current) next = { ...current }
    ;(next as FieldErrorMap)[field] = value
  }
  return next
}

/**
 * 칸 하나짜리 입력(오류 문구 한 개)에서 값이 바뀌었을 때의 오류. 오류가 보이던 때만 다시 검사한 결과로 바꾼다(고치면 빈 문자열).
 * 오류가 없던 칸에는 타이핑 도중 새 오류를 띄우지 않는다. 서버가 돌려준 오류도 칸을 고치면 사라진다.
 */
export function refreshShownError(current: string, fresh: string): string {
  return current ? fresh : current
}

/** 두 값 묶음에서 값이 달라진 칸 이름들. 얕은 비교(객체·배열은 JSON 으로 비교). */
export function changedFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): string[] {
  const names = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...names].filter((name) => !sameValue(before[name], after[name]))
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a === 'object' && typeof b === 'object') return JSON.stringify(a) === JSON.stringify(b)
  return false
}
