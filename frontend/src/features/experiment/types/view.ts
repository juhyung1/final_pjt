import type { ScoreChange } from '@/types/compare'

// 실험 화면 안에서만 쓰는 화면용 타입.

/** 라벨과 값을 한 줄씩 보여 주는 목록(계획·회고)의 한 줄. 값이 비면 emptyText 를 흐리게 보여 준다. */
export interface FactRow {
  label: string
  value: string | null
  emptyText: string
  /** 있으면 값을 새 창 링크로 보여 준다. */
  href?: string
  /** 줄바꿈을 그대로 보여 준다. */
  long?: boolean
}

/** 회고 입력칸 값. 입력 중에는 모두 문자열이고, 다시 하고 싶은 정도만 고르기 전까지 null 이다. */
export interface RetroFormValues {
  actual: string
  outputLink: string
  difficulty: string
  retryIntent: number | null
}

/** 전후 비교 표의 한 줄(두 축 중 하나). before·after 는 화면에 보이는 점수 글자("미확인" 포함)다. */
export interface CompareRow {
  key: 'experience' | 'preference'
  label: string
  before: string
  after: string
  change: ScoreChange
}
