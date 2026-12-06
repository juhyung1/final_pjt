// 여러 기능이 함께 쓰는 공통 타입.

/** 선택지 한 칸. 화면에 보이는 이름(label)과 서버에 보내는 값(value). count 는 탭 뒤에 붙는 건수(선택). */
export interface Option<T extends string | number> {
  value: T
  label: string
  count?: number
  disabled?: boolean
}

/** 달력 칸에 붙는 한 줄 표시(예: "마감 3건"). tone 은 색이다. */
export interface CalendarMark {
  text: string
  tone: 'danger' | 'primary' | 'warning'
}
