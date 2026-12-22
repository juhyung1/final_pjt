// 새로 온 알림을 확인할 때까지 종·배지를 다시 움직이는 규칙(화면을 모르는 순수 상태, 시간·화면 숨김은 주입받는다).
// 이번 접속에서 도착을 알린 알림만 센다(접속할 때 쌓여 있던 안 읽은 알림은 arrive 를 거치지 않는다).

/** 다시 움직이는 간격. 토스트(6초)가 사라지고 조금 뒤에 첫 번째가 온다. */
export const REMIND_INTERVAL_MS = 8000
/** 다시 움직이는 횟수. 화면을 보고 있는 시간으로 1분쯤이다. 그 뒤에는 색·테두리 표시만 남는다. */
export const REMIND_MAX = 7
/** 움직임을 새로 시작하는 가장 짧은 간격. 알림이 몰려와도 퍼지는 원이 1초에 3번 넘게 번쩍이지 않는다(WCAG 2.3.1). */
export const MIN_PULSE_GAP_MS = 1000

export interface AttentionState {
  /** 도착했는데 아직 확인하지 않은 알림이 있다 */
  hasUnseen: boolean
  /** 늘어날 때마다 종·배지가 한 번 움직인다(도착 + 되풀이) */
  pulse: number
  /** 늘어날 때마다 떠 있는 토스트가 한 번 더 빛난다(도착만) */
  arrivalPulse: number
  /** 이 번호까지의 움직임은 그리지 않는다. 확인하면 돌고 있던 움직임도 바로 멈춘다 */
  quietPulse: number
}

export interface AttentionOptions {
  onChange: (state: AttentionState) => void
  /** 화면이 숨겨진 탭인지 */
  isHidden: () => boolean
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (id: unknown) => void
}

export function createArrivalAttention(options: AttentionOptions) {
  const now = options.now ?? (() => Date.now())
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
  const clearTimer =
    options.clearTimer ?? ((id) => clearTimeout(id as ReturnType<typeof setTimeout>))
  const unseen = new Set<number>()
  let pulse = 0
  let arrivalPulse = 0
  let quietPulse = 0
  let reminded = 0
  let lastPulseAt = Number.NEGATIVE_INFINITY
  let timer: unknown = null

  const emit = () =>
    options.onChange({ hasUnseen: unseen.size > 0, pulse, arrivalPulse, quietPulse })

  function cancel() {
    if (timer !== null) clearTimer(timer)
    timer = null
  }

  /** 한 번 움직이게 한다. 바로 앞의 움직임이 아직 도는 중이면 겹쳐 시작하지 않는다. */
  function ring(): boolean {
    if (now() - lastPulseAt < MIN_PULSE_GAP_MS) return false
    lastPulseAt = now()
    pulse += 1
    return true
  }

  function schedule() {
    cancel()
    if (unseen.size === 0 || reminded >= REMIND_MAX || options.isHidden()) return
    timer = setTimer(remind, REMIND_INTERVAL_MS)
  }

  function remind() {
    timer = null
    if (unseen.size === 0 || options.isHidden()) return
    if (ring()) {
      reminded += 1
      emit()
    }
    schedule()
  }

  /** 더 알릴 것이 없다. */
  function forget() {
    unseen.clear()
    reminded = 0
    cancel()
    emit()
  }

  /** 다 확인했거나 계정이 바뀌었다. 돌고 있던 움직임도 멈춘다. */
  function clear() {
    quietPulse = pulse
    forget()
  }

  return {
    /** 새 알림이 도착했다. 되풀이 횟수를 처음부터 다시 센다. */
    arrive(id: number) {
      unseen.add(id)
      reminded = 0
      if (ring()) arrivalPulse += 1
      schedule()
      emit()
    },
    /** 알림 하나를 읽었다. 남은 것이 없으면 멈춘다. */
    read(id: number) {
      if (!unseen.delete(id)) return
      if (unseen.size === 0) clear()
    },
    /** 알림 창·목록을 보고 있을 때 도착했다. 도착 움직임은 한 번 보여 주고 되풀이하지 않는다. */
    seenOnArrival: forget,
    /** 알림 창을 열었거나 토스트를 누르거나 닫았다. */
    acknowledge() {
      if (unseen.size > 0) clear()
    },
    /** 탭이 숨으면 쉬고, 다시 보면 바로 한 번 움직인 뒤 이어서 센다. */
    visibilityChanged() {
      if (options.isHidden()) cancel()
      else if (unseen.size > 0 && reminded < REMIND_MAX) remind()
    },
    /** 로그아웃·계정 전환. 움직임 번호는 늘기만 해야 해서 되돌리지 않는다. */
    reset: clear,
  }
}
