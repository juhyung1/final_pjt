import type { CheckinReason, CheckinScore, CompetencyTag, ExperienceType } from '@/types/experience'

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

/** 체크아웃 입력칸 값. 새 기록 작성 화면과 체크아웃 모달이 같이 쓴다. 미리 골라 둔 값은 없다. */
export interface CheckinFormValues {
  reason: CheckinReason | null
  retryIntent: CheckinScore | null
  immersion: CheckinScore | null
  /** '' 아직 안 고름, 'none' 아직 모르겠어요(jobRoleId null 로 저장), 숫자는 직무 id */
  jobRole: '' | 'none' | number
  difficulty: string
}

/** 체크아웃 입력칸 이름(API 요청 칸 이름) → 오류 문구. */
export type CheckinErrorMap = Partial<
  Record<'reason' | 'retryIntent' | 'immersion' | 'jobRoleId' | 'difficulty', string>
>
