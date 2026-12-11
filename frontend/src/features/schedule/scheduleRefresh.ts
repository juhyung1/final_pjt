// 일정 저장·삭제 뒤 목록을 다시 받는 규칙. 화면에 보이는 보기(달력·목록)만 바로 받고, 다른 보기는 옮겨 갈 때 받는다.
// (저장할 때마다 GET /schedules 가 두 번 나가던 것을 한 번으로 줄인다.) Vue 를 불러오지 않는 순수 함수다.

/** 아직 새로 받지 않은 보기. 보기를 옮길 때 이 값이 true 인 쪽만 받는다. */
export interface ScheduleStale {
  month: boolean
  upcoming: boolean
}

export interface ScheduleLoads {
  /** 달력이 쓰는 한 달 목록 */
  month: boolean
  /** 목록 보기의 다가오는 일정 */
  upcoming: boolean
  /** 목록 보기의 지난 일정(펼쳐 둔 경우) */
  past: boolean
}

export const NOTHING_STALE: ScheduleStale = { month: false, upcoming: false }

/** 저장·삭제 직후: 보이는 보기만 받고, 다른 보기는 오래된 것으로 표시한다. */
export function refreshPlan(
  isCalendar: boolean,
  showPast: boolean,
): { loads: ScheduleLoads; stale: ScheduleStale } {
  return isCalendar
    ? {
        loads: { month: true, upcoming: false, past: false },
        stale: { month: false, upcoming: true },
      }
    : {
        loads: { month: false, upcoming: true, past: showPast },
        stale: { month: true, upcoming: false },
      }
}

/** 보기를 옮겼을 때: 오래된 보기만 받고 그 표시를 지운다. */
export function viewSwitchPlan(
  toCalendar: boolean,
  stale: ScheduleStale,
  showPast: boolean,
): { loads: ScheduleLoads; stale: ScheduleStale } {
  if (toCalendar) {
    return {
      loads: { month: stale.month, upcoming: false, past: false },
      stale: { ...stale, month: false },
    }
  }
  return {
    loads: { month: false, upcoming: stale.upcoming, past: stale.upcoming && showPast },
    stale: { ...stale, upcoming: false },
  }
}
