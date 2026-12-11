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
 * 화면을 떠나기 전 "나갈까요?" 확인창이 쓰는 대기 상태. 막은 이동을 끝내지 않고 붙들어 두는 약속(Promise)을 만든다.
 * wait: 라우터 가드가 돌려줄 약속. 확인창의 답이 오면 true(나간다)·false(머문다)로 끝난다. 이전에 기다리던 것이 있으면 false 로 끝낸다.
 * settle: 확인창의 답을 알린다. 기다리는 것이 없으면 아무 일도 하지 않는다(확인 뒤 창이 닫히며 한 번 더 불려도 안전하다).
 * 이동을 새로 push 하지 않고 원래 이동을 그대로 이어 가므로, 브라우저 뒤로 가기·router.back() 이 기록을 늘리지 않는다.
 */
export function createLeaveDecision() {
  let resolve: ((leave: boolean) => void) | null = null
  return {
    wait(): Promise<boolean> {
      resolve?.(false)
      return new Promise<boolean>((done) => {
        resolve = done
      })
    },
    settle(leave: boolean): void {
      const done = resolve
      resolve = null
      done?.(leave)
    },
  }
}
