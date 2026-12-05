// 여러 기능이 함께 쓰는 공통 타입.

/** 선택지 한 칸. 화면에 보이는 이름(label)과 서버에 보내는 값(value). */
export interface Option<T extends string | number> {
  value: T
  label: string
}
