import type { CompetencyTag, ExperienceType } from '@/types/experience'

/** 작성·수정 폼의 입력값. 입력칸에 묶이므로 날짜·링크는 문자열, 종류는 고르기 전까지 빈 문자열이다. */
export interface ExperienceFormState {
  doneDate: string
  /** 종료일 입력값. 비우면 하루짜리(또는 진행 중). */
  endDate: string
  ongoing: boolean
  type: ExperienceType | ''
  title: string
  task: string
  outputLink: string
  competencies: CompetencyTag[]
}

/** 입력칸 이름 → 오류 문구. 역량 태그 영역 오류는 competencies 에 모은다. */
export type FieldErrorMap = Partial<
  Record<'doneDate' | 'endDate' | 'type' | 'title' | 'task' | 'outputLink' | 'competencies', string>
>
