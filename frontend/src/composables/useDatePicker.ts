import { computed, nextTick, ref, type Ref } from 'vue'
import { seoulToday } from '@/api/challengeStreak'
import { monthTitle } from '@/utils/calendar'
import { clampDate, pickerRange, shiftDateMonth, yearOptions } from '@/utils/dateInput'

export type DatePickerView = 'days' | 'years' | 'months'

interface Options {
  value: string
  min: string
  max: string
  root: Ref<HTMLElement | null>
}

/** 날짜 선택 창의 상태: 지금 화면(날짜·연도·월)과 키보드 초점이 있는 날짜(cursor). cursor 는 늘 고를 수 있는 범위 안이다. */
export function useDatePicker({ value, root, ...given }: Options) {
  // 화면들이 min·max 로 주는 오늘과 같은 서울 날짜. 브라우저 날짜면 해외에서 "오늘"이 범위 밖이 될 수 있다.
  const today = seoulToday()
  // 연도 목록·날짜 격자·‹ › 가 같은 범위를 쓴다(기본 범위도 마찬가지).
  const bounds = pickerRange(given.min, given.max, value, today)
  const { min, max } = bounds
  const view = ref<DatePickerView>('days')
  const cursor = ref(clampDate(value || today, min, max))
  const month = computed(() => cursor.value.slice(0, 7))
  const year = computed(() => Number(cursor.value.slice(0, 4)))

  const isOutside = (from: string, to: string) => to < min || from > max

  const years = computed(() =>
    yearOptions(min, max, value, today).map((y) => ({
      value: y,
      label: String(y), // 눈에는 숫자만(12개가 한눈에 들어오게), 화면 낭독기는 '2026년'
      name: `${y}년`,
      disabled: isOutside(`${y}-01-01`, `${y}-12-31`),
    })),
  )
  const months = computed(() =>
    Array.from({ length: 12 }, (_, i) => {
      const prefix = `${year.value}-${String(i + 1).padStart(2, '0')}`
      return {
        value: i + 1,
        label: `${i + 1}월`,
        disabled: isOutside(`${prefix}-01`, `${prefix}-31`),
      }
    }),
  )
  const title = computed(() => {
    if (view.value === 'years') return '연도 선택'
    return view.value === 'months' ? `${year.value}년` : monthTitle(month.value)
  })
  const canMove = (delta: number) => {
    const next = shiftDateMonth(cursor.value, delta).slice(0, 7)
    return !isOutside(`${next}-01`, `${next}-31`)
  }

  /** 지금 화면의 초점 자리(data-cursor)로 초점을 옮긴다. */
  async function focusCursor() {
    await nextTick()
    root.value?.querySelector<HTMLElement>('[data-cursor]')?.focus()
  }
  function show(next: DatePickerView) {
    view.value = next
    focusCursor()
  }
  function moveTo(date: string) {
    cursor.value = clampDate(date, min, max)
  }
  function moveMonth(delta: number) {
    if (canMove(delta)) moveTo(shiftDateMonth(cursor.value, delta))
  }
  function pickYear(next: number) {
    moveTo(shiftDateMonth(cursor.value, (next - year.value) * 12))
    show('months')
  }
  function pickMonth(next: number) {
    moveTo(shiftDateMonth(cursor.value, next - Number(cursor.value.slice(5, 7))))
    show('days')
  }

  return {
    today,
    bounds,
    view,
    cursor,
    month,
    year,
    years,
    months,
    title,
    canMove,
    focusCursor,
    show,
    moveTo,
    moveMonth,
    pickYear,
    pickMonth,
  }
}
