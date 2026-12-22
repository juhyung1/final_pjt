// 팀 초대·작업 피드백(JL11) 타입. 근거: TeamDtos.java(TeamResponse·Member·SharedItem·FeedbackItem·FeedbackList·FeedbackAuthor), API 명세 v1.3 2.13절.
import type { FieldError } from './api'
import type { PostAuthorInfo } from './community'
import type { CompetencyLevel, CompetencyTag, ExperienceType } from './experience'

/** 서버 TeamDtos.Member. me 는 지금 보는 회원 본인인지. */
export interface RawTeamMember {
  id: number
  nickname?: string | null
  me?: boolean
}

/** 서버 TeamDtos.TeamResponse. */
export interface RawTeam {
  id: number
  name?: string | null
  inviteCode?: string | null
  memberCount?: number | null
  members?: RawTeamMember[] | null
}

export interface TeamMember {
  id: number
  nickname: string
  me: boolean
}

/** 화면 모양. */
export interface Team {
  id: number
  name: string
  inviteCode: string
  memberCount: number
  members: TeamMember[]
}

/** 서버 TeamDtos.SharedItem. 체크아웃·결과물 링크는 일부러 없다. */
export interface RawTeamShare {
  experienceId: number
  owner?: { id?: number | null; nickname?: string | null } | null
  doneDate?: string | null
  type?: ExperienceType | null
  task?: string | null
  competencies?:
    { competencyId: number; name?: string | null; level?: CompetencyLevel | null }[] | null
  feedbackCount?: number | null
  mine?: boolean
}

/** 팀에 공유된 경험 한 줄(화면 모양). */
export interface TeamShare {
  experienceId: number
  owner: { id: number | null; nickname: string }
  doneDate: string
  type: ExperienceType | ''
  task: string
  competencies: CompetencyTag[]
  feedbackCount: number
  mine: boolean
}

/** GET /teams/me/shares 응답. 서버 PageResponse 에 내용만 화면 모양으로 바꾼다. */
export interface TeamSharePage {
  content: TeamShare[]
  page?: number
  size?: number
  totalElements?: number
}

/** 서버가 준 쪽 응답. */
export interface RawTeamSharePage {
  content?: RawTeamShare[] | null
  page?: number
  size?: number
  totalElements?: number
}

/** GET /teams/me/shares 쪽 요청. */
export interface TeamShareParams {
  page: number
  size: number
}

/** 피드백 작성자. 게시판의 normalizeAuthor 결과와 같다(탈퇴한 사용자는 id 없이 링크 없음). */
export type FeedbackAuthor = PostAuthorInfo

/** 서버 TeamDtos.FeedbackItem. */
export interface RawFeedback {
  id: number
  author?: {
    id?: number | null
    nickname?: string | null
    withdrawn?: boolean
    /** 작성자가 이 피드백이 쓰인 팀을 나갔는지. 옛 서버는 보내지 않는다(없으면 false). */
    left?: boolean
  } | null
  body?: string | null
  adopted?: boolean
  createdAt?: string | null
  mine?: boolean
  /** 작성자가 글을 고친 시각(12/21). 고친 적 없거나 옛 서버면 없다. */
  updatedAt?: string | null
}

export interface Feedback {
  id: number
  author: FeedbackAuthor
  /** 작성자가 이 피드백의 팀을 나가 지금은 팀원이 아니다 → 닉네임 옆에 "(나간 팀원)". 탈퇴한 사용자는 false(탈퇴로 표시). */
  authorLeft: boolean
  body: string
  adopted: boolean
  createdAt: string | null
  mine: boolean
  /** 고친 시각. 있으면 목록에 "(수정됨)"을 붙인다. */
  updatedAt: string | null
}

/** 서버 TeamDtos.FeedbackList. */
export interface RawFeedbackList {
  shared?: boolean
  items?: RawFeedback[] | null
}

export interface FeedbackList {
  shared: boolean
  items: Feedback[]
}

/** 피드백 목록 한 건의 버튼 상태. */
export interface FeedbackActions {
  canEdit: boolean
  canDelete: boolean
  canAdopt: boolean
}

/** 화면이 오류로 받는 값. ApiError 가 이 모양을 만족한다. */
export interface TeamError {
  status?: number
  code?: string
  message?: string
  fieldErrors?: FieldError[]
  requestId?: string | null
}

/** 공유 목록 쪽 넘김 상태. ended 는 서버 끝에 닿았는지. */
export interface TeamSharePaging {
  items: TeamShare[]
  nextPage: number
  total: number
  ended: boolean
}

/** 쪽 응답에서 합치는 데 쓰는 부분. */
export interface TeamSharePageInput {
  content?: TeamShare[]
  totalElements?: number
}
