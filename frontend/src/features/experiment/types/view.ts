// 실험 화면 안에서만 쓰는 화면용 타입.

/** 라벨과 값을 한 줄씩 보여 주는 목록(계획·회고)의 한 줄. 값이 비면 emptyText 를 흐리게 보여 준다. */
export interface FactRow {
  label: string
  value: string | null
  emptyText: string
  /** 있으면 값을 새 창 링크로 보여 준다. */
  href?: string
  /** 링크가 여러 개일 때 줄마다 새 창 링크로 보여 준다(값 대신). */
  links?: { text: string; href: string }[]
  /** 줄바꿈을 그대로 보여 준다. */
  long?: boolean
}

/** 회고 입력칸 값. 입력 중에는 모두 문자열이고, 다시 하고 싶은 정도만 고르기 전까지 null 이다. */
export interface RetroFormValues {
  actual: string
  outputLink: string
  /** "+ 링크 추가"로 더 적은 링크들. 첫 링크는 outputLink */
  extraLinks: string[]
  difficulty: string
  retryIntent: number | null
}
