/** 저장해 둔 임시저장 한 건. value 는 폼 값 그대로, savedAt 은 저장한 시각(ms). */
export interface StoredDraft<T> {
  savedAt: number
  value: T
}

/** 임시저장 키. 계정마다·글마다 다르게 해서 다른 사람 것이나 다른 글의 내용이 섞이지 않게 한다. */
export function draftKey(scope: string, userId: string | number, routeId: string | number): string {
  return `draft:${scope}:${userId}:${routeId}`
}

/** sessionStorage 의 문자열을 임시저장으로 읽는다. 모양이 맞지 않으면 null(쓰지 않는다). */
export function parseDraft<T>(raw: string | null): StoredDraft<T> | null {
  if (raw === null) return null
  try {
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null) return null
    const { savedAt, value } = data as { savedAt?: unknown; value?: unknown }
    if (typeof savedAt !== 'number' || value === undefined) return null
    return { savedAt, value: value as T }
  } catch {
    return null
  }
}

/**
 * 임시저장을 불러올지. 지금 폼의 처음 값(baselineJson, 새 글이면 빈 폼, 수정이면 서버 값)과 같으면 불러올 것이 없고,
 * 수정이면 서버 글이 임시저장보다 나중에 고쳐졌을 때(serverUpdatedAt > savedAt) 서버 쪽이 더 새로우니 불러오지 않는다.
 * serverUpdatedAt 을 모르면(undefined) 임시저장을 새것으로 본다.
 */
export function shouldRestoreDraft<T>(
  draft: StoredDraft<T> | null,
  baselineJson: string,
  serverUpdatedAt?: number,
): boolean {
  if (draft === null) return false
  if (JSON.stringify(draft.value) === baselineJson) return false
  if (serverUpdatedAt !== undefined && serverUpdatedAt >= draft.savedAt) return false
  return true
}

/**
 * 화면을 떠나기 전 "나갈까요?" 확인창이 쓰는 상태. 막을 때 가려던 곳(to)을 기억했다가, 확인하면 그곳으로 한 번 통과시킨다.
 * check: 막아야 하면 true(지금 값이 처음 값과 다르고 이미 확인한 것이 아닐 때). allow: 확인했다 → 기억한 곳을 돌려주고 한 번 통과시킨다.
 */
export function createLeaveGate<T>() {
  let target: T | null = null
  let allowed = false
  return {
    check(dirty: boolean, to: T): boolean {
      if (allowed || !dirty) return false
      target = to
      return true
    },
    allow(): T | null {
      const to = target
      target = null
      if (to !== null) allowed = true
      return to
    },
    reset() {
      allowed = false
      target = null
    },
  }
}
