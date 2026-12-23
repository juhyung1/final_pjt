// 알림 도메인 타입. 서버 NotificationDtos.NotificationItem(API 명세 2.15)과 같은 모양이다.
export type NotificationType =
  | 'TEAM_FEEDBACK'
  | 'FEEDBACK_ADOPTED'
  | 'TEAM_JOINED'
  | 'TEAM_INVITED'
  | 'POST_COMMENT'
  | 'COMMENT_REPLIED'
  | 'FOLLOWED'
  | 'AI_JOB_SUCCEEDED'
  | 'AI_JOB_FAILED'
  | 'DEADLINE_D1'
  | 'MENTOR_ASSIGNED'
  | 'MENTOR_REVOKED'
  | 'MENTOR_APPLICATION_REJECTED'

/** 서버는 enum 값 목록을 DB 에서 검사하지 않는다. 모르는 값은 string 으로 받아 "이동 없음"으로 처리한다. */
export interface NotificationItem {
  id: number
  type: NotificationType
  targetType: string
  targetId: number
  actorId: number | null
  actorNickname: string | null
  message: string
  readAt: string | null
  createdAt: string
  /** targetType 이 AI_JOB 일 때만 값이 있고(그 작업의 AI 기능), 다른 알림은 null. 모르는 값이 올 수 있어 string 으로 받는다. */
  aiFeature: string | null
  /** 아래 다섯 칸도 AI_JOB 알림에서만, 그 작업에 저장된 값이 있을 때만 채워진다(없으면 null). 화면 이동용 id 다. */
  snapshotId: number | null
  jobRoleId: number | null
  postingId: number | null
  experienceId: number | null
  experimentId: number | null
}

export interface UnreadCount {
  count: number
}

export interface ReadAllResult {
  updatedCount: number
}

/** 화면 묶음 제목. 목록은 최신순이라 날짜 구간으로 나눠 보여 준다. */
export type NotificationPeriod = '오늘' | '어제' | '이번 주' | '이전'

export interface NotificationGroup {
  period: NotificationPeriod
  items: NotificationItem[]
}
