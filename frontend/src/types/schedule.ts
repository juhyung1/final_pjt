// 내 일정(JL20) 타입. 근거: ScheduleDtos.java(WriteRequest·ScheduleItem·ScheduleListResponse), API 명세 v1.3 2.18절.
import type { FieldError } from './api'

/** 일정 종류. 서버가 받는 세 가지(대문자 그대로). */
export type ScheduleType = 'DEADLINE' | 'INTERVIEW' | 'ETC'

/** 서버 ScheduleDtos.ScheduleItem. scheduleTime 은 HH:mm(없으면 null), postingTitle·company 는 연결한 등록 공고의 지금 제목과 회사다. */
export interface RawSchedule {
  id: number
  type?: string | null
  title?: string | null
  scheduleDate?: string | null
  scheduleTime?: string | null
  memo?: string | null
  postingId?: number | null
  postingTitle?: string | null
  company?: string | null
  /** 실시간 공공기관 공고를 저장해 만든 일정에만 온다. */
  livePostingId?: number | null
}

/** GET /schedules 응답. 서버 ScheduleListResponse(items). */
export interface RawScheduleList {
  items?: RawSchedule[] | null
}

/** 화면 모양. 시각·메모가 없으면 빈 문자열, 공고가 없으면 postingId 는 null. */
export interface Schedule {
  id: number
  type: string
  title: string
  scheduleDate: string
  scheduleTime: string
  memo: string
  postingId: number | null
  postingTitle: string
  /** 연결한 등록 공고의 회사. 없으면 빈 문자열 */
  company: string
  /** 실시간 공공기관 공고를 저장해 만든 일정에만 있다. */
  livePostingId?: number
}

/** 입력칸 값. postingId 는 select 값이라 문자열(없으면 빈 문자열), type 이 빈 문자열이면 아직 고르지 않은 것이다. */
export interface ScheduleForm {
  type: string
  title: string
  scheduleDate: string
  scheduleTime: string
  memo: string
  postingId: string
}

/** POST·PATCH 본문. 서버 ScheduleDtos.WriteRequest. 안 보낸 시각·메모·공고는 서버가 비운다. */
export interface SchedulePayload {
  type: string
  title: string
  scheduleDate: string
  scheduleTime: string | null
  memo: string | null
  postingId: number | null
  /** 실시간 공공기관 공고의 면접 일정을 만들 때만 보낸다. postingId 와 함께 줄 수 없다. */
  livePostingId?: number
}

/** 날짜 범위(둘 다 포함). GET /schedules 의 from·to. */
export interface ScheduleRange {
  from: string
  to: string
}

/** 같은 날짜끼리 묶은 일정. */
export interface ScheduleDayGroup {
  date: string
  label: string
  items: Schedule[]
}

/** 공고 연결 선택지 한 칸. */
export interface PostingChoice {
  postingId: number
  title: string
  company: string
}

/** 공고 연결 선택지를 만들 때 받는 지원 현황·관심 공고 항목(공통 칸만). */
export interface PostingChoiceSource {
  postingId: number | null
  title?: string | null
  company?: string | null
}

/** 화면이 오류로 받는 값. ApiError 가 이 모양을 만족한다(테스트는 { status, code, message } 만 던진다). */
export interface ScheduleError {
  status?: number
  code?: string
  message?: string
  fieldErrors?: FieldError[]
  requestId?: string | null
}

/** 저장하다 실패해 남겨 둔 입력. key 는 scheduleTargetKey 로 만든 대상 열쇠다. */
export interface ScheduleDraft {
  key: string
  form: ScheduleForm
}

/** 마지막 동작 결과. 새 동작을 시작하면 화면이 지운다. */
export type ScheduleNotice = '' | 'created' | 'updated' | 'deleted'

/** S-34 화면 상태. seq 는 번호표, month 는 보고 있는 달(yyyy-MM)이다. */
export interface ScheduleState {
  seq: number
  loading: boolean
  error: ScheduleError | null
  items: Schedule[]
  month: string
  saving: boolean
  deleting: boolean
  saveError: string
  fieldErrors: Record<string, string>
  deleteError: string
  notice: ScheduleNotice
  draft: ScheduleDraft | null
}

/** 입력창을 열 때 쓰는 값 모양을 고르는 인자. */
export interface FormForOpenOptions {
  schedule?: Schedule | null
  defaultDate?: string
  draft?: ScheduleForm | null
}
