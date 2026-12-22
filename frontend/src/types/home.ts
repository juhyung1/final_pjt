// 홈(JL12) 타입. 근거: HomeDtos.java(Notice·RecentExperience·HomeExperiment·SavedPosting·HomeResponse), API 명세 v1.3 2.9절.
import type { RouteLocationRaw } from 'vue-router'
import type { ExperienceType } from './experience'

/** 서버 HomeDtos.Notice. 문구는 화면이 code 로 정한다(문자열 배열로 와도 받는다). */
export interface RawHomeNotice {
  code?: string | null
  message?: string | null
  experienceId?: number | null
  /** NEED_CHECKIN 전용: 체크아웃이 없는 기록의 제목(제목이 없으면 한 일 앞부분)과 날짜('YYYY-MM-DD'). 옛 서버는 주지 않는다. */
  experienceTitle?: string | null
  experienceDate?: string | null
  /** NEW_MATCHED_POSTINGS(새 맞춤 공고) 전용: 새로 도착한 건수와 "직무 · 회사" 목록. 서버에는 아직 없다(백엔드 필요). */
  count?: number | null
  items?: string[] | null
}

/** 서버 HomeDtos.RecentExperience. */
export interface RawHomeExperience {
  id: number
  doneDate?: string | null
  type?: ExperienceType | null
  task?: string | null
}

/** 서버 HomeDtos.HomeExperiment. 이름이 다른 서버를 위해 experimentId 도 받는다. */
export interface RawHomeExperiment {
  id?: number
  experimentId?: number
  task?: string | null
  status?: string | null
  jobRoleName?: string | null
  budgetMinutes?: number | null
  /** 아래 넷은 서버에 아직 없는 값이다(백엔드 필요). 있으면 홈 "진행 중인 실험" 카드가 단계 진행과 다음 시각을 보여 준다. */
  taskKind?: string | null
  stepsDone?: number | null
  stepsTotal?: number | null
  nextAt?: string | null
}

/** 서버 HomeDtos.SavedPosting. 스크랩 모양(id 가 스크랩 id)으로 오면 postingId 가 공고 id 다. */
export interface RawHomePosting {
  postingId?: number | null
  /** 실시간 공공기관 공고일 때만 값이 있다(그때 postingId 는 null). */
  livePostingId?: number | null
  id?: number
  title?: string | null
  company?: string | null
  expiresAt?: string | null
  expired?: boolean | null
  /** 내 공고 관리(지원 상태)에 이 공고가 있을 때만 온다: PLANNED·APPLIED·INTERVIEW·OFFER·REJECTED. 없으면 null. */
  applicationStatus?: string | null
  /** 지원 상태에 남긴 메모. 행이 없거나 메모가 비어 있으면 null. */
  applicationMemo?: string | null
}

/**
 * 서버 HomeDtos.HomeResponse. 아래 이름이 아닌 옛 이름(guides·scraps 등)으로 와도 normalizeHome 이 받는다.
 */
export interface RawHome {
  notices?: (RawHomeNotice | string)[] | null
  guides?: (RawHomeNotice | string)[] | null
  messages?: (RawHomeNotice | string)[] | null
  recentExperiences?: RawHomeExperience[] | null
  recentRecords?: RawHomeExperience[] | null
  ongoingExperiments?: RawHomeExperiment[] | null
  inProgressExperiments?: RawHomeExperiment[] | null
  activeExperiments?: RawHomeExperiment[] | null
  retroExperiments?: RawHomeExperiment[] | null
  retroTargets?: RawHomeExperiment[] | null
  needRetroExperiments?: RawHomeExperiment[] | null
  savedPostings?: RawHomePosting[] | null
  scraps?: RawHomePosting[] | null
  scrapPostings?: RawHomePosting[] | null
  /** 내 직무 분석 카드의 "강점 작업" 칩. 서버에는 아직 없다(백엔드 필요). */
  strengthTags?: string[] | null
}

/** 안내 문구 코드 하나의 화면 문구와 이동 위치. to 가 돌려주는 값은 router.push 에 그대로 넘긴다. */
export interface HomeNoticeCode {
  text: string
  actionLabel: string
  to: (notice: { experienceId: number | null }) => RouteLocationRaw
}

/** 화면 모양. to 가 없으면 이동 버튼 없이 문구만 보인다. */
export interface HomeNotice {
  key: string
  code: string
  text: string
  actionLabel: string
  to: RouteLocationRaw | null
  /** 띠 안의 보조 설명(새 맞춤 공고 목록, 체크아웃이 없는 기록의 날짜·제목). 없으면 빈 문자열. */
  detail: string
}

export interface HomeExperience {
  id: number
  doneDate: string
  type: ExperienceType | ''
  task: string
}

export interface HomeExperiment {
  id: number
  task: string
  status: string
  jobRoleName: string
  budgetMinutes: number | null
  taskKind: string
  stepsDone: number | null
  stepsTotal: number | null
  nextAt: string | null
}

export interface HomePosting {
  /** 공고 id (스크랩 id 가 아니다). 실시간 공공기관 공고면 그 일련번호다. */
  id: number
  /** 실시간 공공기관 공고일 때만 있다. */
  livePostingId?: number
  title: string
  company: string
  expiresAt: string | null
  /** 서버가 정한 마감 여부. 없으면 null 이라 마감 배지가 날짜로 계산한다. */
  expired: boolean | null
  /** 지원 상태 값(ApplicationStatus). 지원 상태가 없거나 모르는 값이면 null. 홈은 보여 주기만 한다. */
  applicationStatus: string | null
  /** 지원 메모(앞뒤 공백 없음). 없으면 null. */
  applicationMemo: string | null
}

export interface Home {
  notices: HomeNotice[]
  recentExperiences: HomeExperience[]
  ongoingExperiments: HomeExperiment[]
  retroExperiments: HomeExperiment[]
  savedPostings: HomePosting[]
  strengthTags: string[]
  /** 새 맞춤 공고 건수(NEW_MATCHED_POSTINGS 안내의 count). 없으면 0. */
  matchedCount: number
}
