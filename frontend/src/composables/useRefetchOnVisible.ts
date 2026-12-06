import { onScopeDispose } from 'vue'

/** 이 값 안에서는 다시 불러오지 않는다. 탭을 빠르게 오가도 요청이 몰리지 않게 한다. */
export const REFETCH_MIN_INTERVAL_MS = 15_000

/** 테스트에서 가짜로 바꿔 끼울 수 있게 `document` 에서 쓰는 부분만 적는다. */
export interface VisibilityTarget {
  readonly visibilityState: string
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

export interface RefetchOnVisibleOptions {
  /** 다시 읽는 함수. 읽기 요청만 넣는다(분석 실행 같은 쓰기 요청을 넣지 않는다). */
  refetch: () => unknown
  /** 화면이 이미 요청 중이거나 작업 중이면 true. 그동안은 건너뛴다. */
  isBusy?: () => boolean
  minIntervalMs?: number
  now?: () => number
  target?: VisibilityTarget
}

/**
 * 브라우저 탭이 다시 보이게 되면(visibilitychange → visible) refetch 를 부른다.
 * 요청 중이거나 isBusy 가 true 이면, 또는 마지막 요청(처음에는 이 함수를 부른 때)으로부터
 * minIntervalMs 가 안 지났으면 건너뛴다. 정리는 컴포넌트(또는 effect scope)가 끝날 때 저절로 한다.
 */
export function useRefetchOnVisible(options: RefetchOnVisibleOptions) {
  const {
    refetch,
    isBusy,
    minIntervalMs = REFETCH_MIN_INTERVAL_MS,
    now = Date.now,
    target = document,
  } = options

  // 화면은 보통 막 처음 데이터를 읽은 직후에 이 함수를 부르므로, 그때를 첫 요청으로 친다.
  let lastAt = now()
  let inFlight = false

  function onChange() {
    if (target.visibilityState !== 'visible') return
    if (inFlight || isBusy?.()) return
    if (now() - lastAt < minIntervalMs) return
    lastAt = now()
    inFlight = true
    void (async () => {
      try {
        await refetch()
      } catch {
        // 실패해도 화면은 보던 내용을 그대로 둔다. 다음에 다시 보일 때 다시 시도한다.
      } finally {
        inFlight = false
      }
    })()
  }

  target.addEventListener('visibilitychange', onChange)
  onScopeDispose(() => target.removeEventListener('visibilitychange', onChange))
}
