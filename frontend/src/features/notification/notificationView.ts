// 알림을 화면에 보여 줄 때 쓰는 순수 함수: 종류별 라벨·아이콘·색, 이동 경로, 시간 표시, 날짜 구간 묶기, 벨 배지 글자.
// 색은 Figma 알림 색 토큰(notify-*)이다. 이동 경로는 API 명세 2.15 "type → 이동 화면(제안)" 표를 따른다.
import type { IconName } from '@/utils/icons'
import type {
  NotificationGroup,
  NotificationItem,
  NotificationPeriod,
  NotificationType,
} from './types/notification'

export interface NotificationKind {
  label: string
  icon: IconName
  /** 종류 글자와 아이콘 색 */
  textClass: string
  /** 아이콘 동그라미 배경(같은 색 12%) */
  circleClass: string
}

export const NOTIFICATION_KINDS: Record<NotificationType, NotificationKind> = {
  TEAM_FEEDBACK: {
    label: '팀 피드백',
    icon: 'feedback',
    textClass: 'text-notify-feedback',
    circleClass: 'bg-notify-feedback/12',
  },
  FEEDBACK_ADOPTED: {
    label: '피드백 채택',
    icon: 'feedback',
    textClass: 'text-notify-feedback',
    circleClass: 'bg-notify-feedback/12',
  },
  TEAM_JOINED: {
    label: '팀 합류',
    icon: 'team',
    textClass: 'text-notify-team',
    circleClass: 'bg-notify-team/12',
  },
  POST_COMMENT: {
    label: '댓글',
    icon: 'comment',
    textClass: 'text-notify-comment',
    circleClass: 'bg-notify-comment/12',
  },
  FOLLOWED: {
    label: '팔로우',
    icon: 'follow',
    textClass: 'text-notify-follow',
    circleClass: 'bg-notify-follow/12',
  },
  AI_JOB_SUCCEEDED: {
    label: 'AI 완료',
    icon: 'ai-success',
    textClass: 'text-notify-ai-success',
    circleClass: 'bg-notify-ai-success/12',
  },
  AI_JOB_FAILED: {
    label: 'AI 실패',
    icon: 'ai-fail',
    textClass: 'text-notify-ai-fail',
    circleClass: 'bg-notify-ai-fail/12',
  },
  DEADLINE_D1: {
    label: '마감 D-1',
    icon: 'deadline',
    textClass: 'text-notify-deadline',
    circleClass: 'bg-notify-deadline/12',
  },
}

/** 서버에 없는 종류가 와도 화면이 깨지지 않게 하는 기본 모양 */
const FALLBACK_KIND: NotificationKind = {
  label: '알림',
  icon: 'bell',
  textClass: 'text-text-muted',
  circleClass: 'bg-neutral-100',
}

function isKnownType(type: string): type is NotificationType {
  return type in NOTIFICATION_KINDS
}

export function notificationKind(type: string): NotificationKind {
  return isKnownType(type) ? NOTIFICATION_KINDS[type] : FALLBACK_KIND
}

/**
 * 화면이 이미 결과를 받은 AI 작업(jobId)의 아직 안 읽은 완료·실패 알림. 없으면 빈 배열.
 * AI_JOB 알림의 targetId 는 AI 작업 id 다. 같은 작업을 다시 시도하면 알림이 여러 건일 수 있어 모두 돌려준다.
 */
export function unreadAiJobNotices(
  items: readonly NotificationItem[],
  jobId: number | null | undefined,
): NotificationItem[] {
  if (jobId == null) return []
  return items.filter(
    (item) =>
      item.targetType === 'AI_JOB' &&
      item.targetId === jobId &&
      !item.readAt &&
      (item.type === 'AI_JOB_SUCCEEDED' || item.type === 'AI_JOB_FAILED'),
  )
}

/**
 * 안 읽은 알림을 쪽 단위로 훑어 jobId 작업의 완료·실패 알림을 찾는다(처음 쪽보다 오래된 알림도 찾는다).
 * fetchPage 는 안 읽은 알림만 주는 쪽 조회다. 찾으면 바로 멈추고, 끝에 닿거나 maxPages 쪽까지 보면 멈춘다.
 */
export async function findUnreadAiJobNotices(
  fetchPage: (page: number) => Promise<{ content: NotificationItem[]; totalElements: number }>,
  jobId: number | null | undefined,
  pageSize: number,
  maxPages = 6,
): Promise<NotificationItem[]> {
  if (jobId == null) return []
  for (let page = 0; page < maxPages; page++) {
    const data = await fetchPage(page)
    const found = unreadAiJobNotices(data.content, jobId)
    if (found.length > 0) return found
    if ((page + 1) * pageSize >= data.totalElements || data.content.length === 0) return []
  }
  return []
}

/** 화면이 받은 AI 작업의 결과. 서버는 SUCCEEDED 면 AI_JOB_SUCCEEDED, FAILED 면 AI_JOB_FAILED 알림을 만든다. */
export type AiJobOutcome = 'SUCCEEDED' | 'FAILED'

export function aiJobOutcomeNoticeType(outcome: AiJobOutcome): NotificationType {
  return outcome === 'SUCCEEDED' ? 'AI_JOB_SUCCEEDED' : 'AI_JOB_FAILED'
}

export interface SettleAiJobNoticesOptions {
  outcome: AiJobOutcome
  /** 재조회 사이 대기(ms). 이 횟수 + 1 번까지만 조회하고 멈춘다. */
  retryMs: readonly number[]
  /** 이 결과를 받은 시도가 아직 유효한지. false 가 되면 바로 멈춘다. */
  alive: () => boolean
  wait: (ms: number) => Promise<void>
  /** 이 작업의 안 읽은 완료·실패 알림을 조회한다. */
  lookup: () => Promise<NotificationItem[]>
  markRead: (notice: NotificationItem) => Promise<unknown>
  /**
   * 화면이 받은 작업 응답의 완료 시각(finishedAt, 서버 시각). 있으면 이 시각 이후에 만들어진(또는 갱신된) 알림만 이번 결과의 알림으로 본다.
   * 없으면(이전 서버·알 수 없는 형식) 알림 type 만 본다.
   */
  finishedAt?: string | null
}

const SERVER_TIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/

/**
 * 서버 시각 문자열을 초 단위 숫자로 바꾼다. 서버(LocalDateTime)는 시간대 없는 문자열을 주므로 브라우저 시간대를 적용하지 않고
 * 적힌 숫자 그대로 읽는다(작업 완료 시각과 알림 시각이 같은 서버 시계라 둘을 그대로 견줄 수 있다). 시간대가 붙어 있으면 그 시각으로 읽는다.
 * 소수 초는 버린다(DB 칸마다 정밀도가 다를 수 있어서). 읽을 수 없으면 null.
 */
export function serverSeconds(value: string | null | undefined): number | null {
  const m = value ? SERVER_TIME.exec(value) : null
  if (!m) return null
  if (m[7]) {
    const ms = Date.parse(value as string)
    return Number.isNaN(ms) ? null : Math.floor(ms / 1000)
  }
  const [y, mo, d, h, mi, sec] = m.slice(1, 7).map(Number)
  return Date.UTC(y, mo - 1, d, h, mi, sec) / 1000
}

/**
 * 화면이 받은 결과(outcome)에 해당하는 알림을 찾아 읽음 처리할 때까지 조회를 이어 간다.
 * 서버는 결과를 먼저 저장하고 알림을 커밋 뒤에 만들기 때문에, 같은 작업의 옛 실패 알림만 먼저 보일 수 있다.
 * 옛 알림은 찾는 대로 함께 읽음 처리하되, 이번 결과의 알림을 읽음 처리하기 전에는 끝내지 않는다.
 * 이번 결과의 알림이란 결과 type 이고 만든 시각이 finishedAt 이상인 알림이다(실패를 재시도해 또 실패하면 옛 실패 알림도 같은 type 이라 시각으로 가른다.
 * 서버는 안 읽은 실패 알림이 있으면 새로 만들지 않고 그 알림의 시각을 갱신하므로, 갱신된 옛 알림은 이번 결과의 알림이다).
 * 끝내 못 찾아도 retryMs 안에서만 다시 보고 멈춘다.
 */
export async function settleAiJobNotices(options: SettleAiJobNoticesOptions): Promise<void> {
  const { outcome, retryMs, alive, wait, lookup, markRead, finishedAt } = options
  const wanted = aiJobOutcomeNoticeType(outcome)
  const finishedSec = serverSeconds(finishedAt)
  const isThisResult = (notice: NotificationItem) => {
    if (notice.type !== wanted) return false
    if (finishedSec === null) return true
    const createdSec = serverSeconds(notice.createdAt)
    return createdSec !== null && createdSec >= finishedSec
  }
  for (let attempt = 0; attempt <= retryMs.length; attempt++) {
    if (attempt > 0) await wait(retryMs[attempt - 1])
    if (!alive()) return
    const notices = await lookup()
    if (!alive()) return
    if (notices.length === 0) continue
    await Promise.all(notices.map((notice) => markRead(notice)))
    if (notices.some(isThisResult)) return
  }
}

type AiNotificationFields = Pick<
  NotificationItem,
  'aiFeature' | 'postingId' | 'experienceId' | 'experimentId'
>

/** AI_JOB 알림의 targetId 는 AI 작업 id 다. 숫자가 아니면 쿼리를 붙이지 않는다. */
function aiJobQuery(aiJobId: number | null | undefined, ...extra: string[]): string {
  const params =
    typeof aiJobId === 'number' && Number.isInteger(aiJobId) ? [`aiJobId=${aiJobId}`] : []
  const all = [...extra, ...params]
  return all.length ? `?${all.join('&')}` : ''
}

/**
 * AI 작업(AI_JOB) 알림의 이동 경로. API 명세 2.15 "AI 알림 이동" 표를 따른다.
 * EXPERIMENT 는 제안 화면이 ?aiJobId= 가 있어야 기존 제안을 읽으므로 알림의 작업 id 를 붙이고,
 * RETRO·COVER_*·POSTING_HELPER 도 그 결과를 다시 열도록 같은 쿼리를 붙인다(COVER_REVIEW 는 tab=review 도).
 * 필요한 id 가 null 이면 이동 없음(null)이고, RETRO 만 실험 목록으로 보낸다(12/07 이전 작업은 experimentId 가 없다).
 * 모르는 aiFeature(EXTRACT 등)와 aiFeature 가 null 인 경우(작업 행이 지워짐)도 이동 없음이다.
 */
function aiJobTarget(
  item: Partial<AiNotificationFields> & { targetId?: number | null },
): string | null {
  switch (item.aiFeature) {
    case 'BRIEFING':
      return '/analysis'
    case 'JOB_COMPARE':
      // 임시: ai_job 에 직무 id 하나만 저장돼 a/b 를 복원할 수 없으므로 직무 목록으로 보낸다(동결 이후 개선).
      return '/jobs'
    case 'EXPERIMENT':
      return `/experiments/proposals${aiJobQuery(item.targetId)}`
    case 'RETRO':
      return item.experimentId != null
        ? `/experiments/${item.experimentId}/retro${aiJobQuery(item.targetId)}`
        : '/experiments'
    case 'SKILL_TAG':
      return item.experienceId != null ? `/experiences/${item.experienceId}/edit` : null
    case 'COVER_DRAFT':
      return item.postingId != null
        ? `/postings/${item.postingId}/cover-letter${aiJobQuery(item.targetId)}`
        : null
    case 'COVER_REVIEW':
      return item.postingId != null
        ? `/postings/${item.postingId}/cover-letter${aiJobQuery(item.targetId, 'tab=review')}`
        : null
    case 'POSTING_HELPER':
      return item.postingId != null
        ? `/postings/${item.postingId}${aiJobQuery(item.targetId)}`
        : null
    default:
      return null
  }
}

/** 팀 화면에서 공유된 기록 한 줄을 가리키는 해시. TeamSharedItem 의 id 와 같다. */
export function sharedItemHash(experienceId: number | string): string {
  return `#shared-${experienceId}`
}

/** `#shared-{경험 id}` 해시에서 경험 id 를 읽는다. 그 모양이 아니면 null. */
export function sharedItemIdFromHash(hash: string): number | null {
  const m = /^#shared-(\d+)$/.exec(hash)
  return m ? Number(m[1]) : null
}

/** 경험 상세에서 "팀 공유·피드백" 카드를 가리키는 해시. ExperienceTeamCard 의 id 와 같다. */
export const FEEDBACK_HASH = '#feedback'

/**
 * 알림을 눌렀을 때 갈 경로. 모르는 targetType 은 null("이동 없음").
 * EXPERIENCE 알림은 받는 사람에 따라 갈 곳이 다르다. 경험 상세(/experiences/{id})는 주인만 열 수 있으므로:
 * - TEAM_FEEDBACK(받는 사람 = 경험 주인): 경험 상세의 팀 공유·피드백 카드로 간다.
 * - FEEDBACK_ADOPTED(받는 사람 = 피드백 작성자): 주인이 아니라 404 가 되므로, 작성자가 볼 수 있는 팀 화면의 그 기록 줄로 간다.
 */
export function notificationTarget(
  item: Pick<NotificationItem, 'targetType' | 'targetId'> &
    Partial<Pick<NotificationItem, 'type'>> &
    Partial<AiNotificationFields>,
): string | null {
  switch (item.targetType) {
    case 'EXPERIENCE':
      if (item.type === 'FEEDBACK_ADOPTED') return `/team${sharedItemHash(item.targetId)}`
      if (item.type === 'TEAM_FEEDBACK') return `/experiences/${item.targetId}${FEEDBACK_HASH}`
      return `/experiences/${item.targetId}`
    case 'POST':
      return `/community/${item.targetId}`
    case 'USER':
      return `/users/${item.targetId}`
    case 'TEAM':
      return '/team'
    case 'POSTING':
      return `/postings/${item.targetId}`
    case 'SCHEDULE':
      return '/schedules'
    case 'AI_JOB':
      return aiJobTarget(item)
    default:
      return null
  }
}

/** 알림 줄의 종류 라벨 옆에 붙이는 행위자 이름. 행위자가 없으면 빈 문자열. 탈퇴한 사람은 서버가 "탈퇴한 사용자"로 준다. */
export function notificationActorLabel(item: Pick<NotificationItem, 'actorNickname'>): string {
  return item.actorNickname?.trim() ?? ''
}

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** "방금" · "5분 전" · "1시간 전" · "어제" · "12월 2일" */
export function formatNotificationTime(createdAt: string, now: Date = new Date()): string {
  const created = new Date(createdAt)
  const diff = now.getTime() - created.getTime()
  if (diff < MINUTE) return '방금'
  const sameDay = startOfDay(created) === startOfDay(now)
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}분 전`
  if (sameDay) return `${Math.floor(diff / HOUR)}시간 전`
  if (startOfDay(now) - startOfDay(created) === 24 * HOUR) return '어제'
  return `${created.getMonth() + 1}월 ${created.getDate()}일`
}

/** 오늘(같은 날) · 어제(달력상 하루 전) · 이번 주(2~6일 전) · 이전(7일 이상) */
export function notificationPeriod(createdAt: string, now: Date = new Date()): NotificationPeriod {
  const days = (startOfDay(now) - startOfDay(new Date(createdAt))) / (24 * HOUR)
  if (days < 1) return '오늘'
  if (days < 2) return '어제'
  return days < 7 ? '이번 주' : '이전'
}

const PERIODS: NotificationPeriod[] = ['오늘', '어제', '이번 주', '이전']

/** 최신순 목록을 구간별로 묶는다. 빈 구간은 뺀다. */
export function groupNotifications(
  items: NotificationItem[],
  now: Date = new Date(),
): NotificationGroup[] {
  return PERIODS.map((period) => ({
    period,
    items: items.filter((item) => notificationPeriod(item.createdAt, now) === period),
  })).filter((group) => group.items.length > 0)
}

/**
 * 목록 안에서 "여기까지 읽었어요" 구분선을 넣을 자리: 앞에 안 읽은 알림이 하나 이상 있고 처음으로 나오는 읽은 알림의 id.
 * 전부 안 읽었거나 전부 읽었거나 읽은 알림이 맨 앞부터면(안 읽은 것이 없으면) 구분선이 필요 없어 null 이다. 목록은 최신순이다.
 */
export function readDividerId(items: Pick<NotificationItem, 'id' | 'readAt'>[]): number | null {
  let hasUnread = false
  for (const item of items) {
    if (item.readAt === null) hasUnread = true
    else if (hasUnread) return item.id
  }
  return null
}

/** 벨 배지 글자. 0 이면 배지를 그리지 않는다(빈 문자열). 99 를 넘으면 "99+". */
export function unreadBadgeText(count: number): string {
  if (count <= 0) return ''
  return count > 99 ? '99+' : String(count)
}
