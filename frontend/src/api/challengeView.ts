// S-26·S-27 챌린지 화면이 쓰는 보조 함수. 챌린지 API 자체(challenges.ts)는 임주형 담당이라 고치지 않고,
// 화면에서 필요한 응답 정리·오류 문구·인증할 활동 목록 읽기만 여기에 둔다.
import http from './http'
import { listExperiences } from './experiences'
import { listExperiments } from './experiments'
import { checkinWrittenDate } from './checkins'
import { lastCertifiableDate } from './challengeStreak'
import type { ApiError, PageResponse } from '@/types/api'
import type { Option } from '@/types/common'
import type { Checkin } from '@/types/experience'
import type {
  ActivityCandidate,
  ActivityType,
  ChallengeAction,
  ChallengeDetail,
  ChallengeSummary,
  CheckinRef,
  RawChallengeDetail,
  RawChallengeSummary,
} from '@/types/challenge'

// --- 응답 정리: 백엔드 ChallengeDtos 의 필드 이름 그대로, 빠진 값만 채운다 ---

/** 목록 카드 (ChallengeSummary) */
export function normalizeSummary(item: RawChallengeSummary): ChallengeSummary {
  return {
    id: item.id,
    title: item.title ?? '',
    jobRoleId: item.jobRoleId ?? null,
    jobRoleName: item.jobRoleName ?? '',
    imageUrl: item.imageUrl || null,
    startDate: item.startDate ?? '',
    endDate: item.endDate ?? '',
    targetCount: item.targetCount ?? 0,
    period: item.period ?? 'ONGOING',
    joined: item.joined === true,
    achieved: item.achieved ?? 0,
  }
}

/** 상세 (ChallengeDetail). participation 은 참여 중일 때만 객체, 아니면 null. */
export function normalizeDetail(item: RawChallengeDetail): ChallengeDetail {
  const p = item.participation
  const target = item.targetCount ?? 0
  return {
    id: item.id,
    title: item.title ?? '',
    description: item.description ?? '',
    jobRoleId: item.jobRoleId ?? null,
    jobRoleName: item.jobRoleName ?? '',
    imageUrl: item.imageUrl || null,
    startDate: item.startDate ?? '',
    endDate: item.endDate ?? '',
    targetCount: target,
    period: item.period ?? 'ONGOING',
    participation: p
      ? {
          joinedAt: p.joinedAt ?? null,
          progress: {
            achieved: p.progress?.achieved ?? 0,
            targetCount: p.progress?.targetCount ?? target,
            rate: p.progress?.rate ?? 0,
          },
          certifications: (p.certifications ?? []).map((c) => ({
            id: c.id,
            activityType: c.activityType,
            activityId: c.activityId,
            label: c.label ?? '',
            activityDate: c.activityDate ?? '',
            createdAt: c.createdAt ?? null,
          })),
        }
      : null,
  }
}

export const formatPeriodRange = (start: string, end: string): string => `${start} ~ ${end}`

// --- 오류 문구: 서버 code → 화면 문구. 없으면 서버가 준 message 를 쓴다 ---
const CODE_MESSAGES: Record<string, string> = {
  ALREADY_JOINED: '이미 참여 중인 챌린지예요.',
  CHALLENGE_ENDED: '끝난 챌린지에는 참여할 수 없어요.',
  NOT_JOINED: '챌린지에 참여한 뒤에 인증할 수 있어요.',
  CHALLENGE_NOT_ONGOING: '진행 중인 챌린지에서만 인증하거나 취소할 수 있어요.',
  ALREADY_CERTIFIED: '이미 인증한 활동이에요.',
  EXPERIMENT_NOT_COMPLETED: '회고까지 마친 실험만 인증할 수 있어요.',
  ACTIVITY_OUT_OF_PERIOD: '챌린지 기간 안에 한 활동만 인증할 수 있어요.',
  ACTIVITY_IN_FUTURE: '오늘 이후 날짜의 활동은 인증할 수 없어요.',
  ACTIVITY_NOT_FOUND: '인증할 활동을 찾을 수 없어요.',
  CERTIFICATION_NOT_FOUND: '인증 내역을 찾을 수 없어요.',
}

// 같은 코드라도 동작에 따라 뜻이 다른 것. 참여 취소 때 NOT_JOINED 는 "이미 참여를 취소했다"는 뜻이다.
const ACTION_CODE_MESSAGES: Partial<Record<ChallengeAction, Record<string, string>>> = {
  leave: { NOT_JOINED: '이미 참여를 취소한 챌린지예요.' },
}

/** toApiError 결과 → 화면에 보일 문구. 매핑이 없는 오류는 문의 번호를 붙인다. action 은 run() 의 key(join·leave·certify·uncertify·open). */
export function challengeErrorMessage(err: ApiError, action?: ChallengeAction): string {
  const byAction = action ? ACTION_CODE_MESSAGES[action]?.[err.code] : undefined
  if (byAction) return byAction
  const byCode = CODE_MESSAGES[err.code]
  if (byCode) return byCode
  return err.requestId ? `${err.message} (문의 번호 ${err.requestId})` : err.message
}

// --- 인증할 활동 후보 ---
// 서버는 인증 때 "내 활동이 챌린지 기간 안인지"를 다시 검사한다. 화면은 후보를 미리 기간으로 걸러 보여 줄 뿐이다.
// 체크아웃: GET /checkins?sort=createdAt (체크아웃을 남긴 날 최신순, 쪽당 최대 50). 실험: GET /experiments?status=COMPLETED (완료 = 회고 저장).
// 최대 4쪽(200건)까지만 읽는다. 그보다 오래된 기록은 후보에 나오지 않을 수 있다.
const PAGE_SIZE = 50
const MAX_PAGES = 4

const inRange = (date: string, start: string, end: string): boolean =>
  Boolean(date) && date >= start && date <= end
// 서버는 오늘(Asia/Seoul) 이후 날짜의 활동 인증을 409 ACTIVITY_IN_FUTURE 로 막는다. 후보도 오늘까지로 미리 줄여서 그 오류를 볼 일이 없게 한다(lastCertifiableDate).

/** GET /checkins/{id} — 인증 내역의 체크아웃에서 경험 기록(S-08)으로 가려고 experienceId 를 얻는다. */
export async function getCheckin(id: number): Promise<CheckinRef> {
  const { data } = await http.get<CheckinRef>(`/checkins/${id}`)
  return data
}

/** 기간 안의 내 체크아웃. 라벨은 체크아웃이 달린 경험 기록의 제목이다(제목이 없으면 할 일(task)). */
export async function listCheckinCandidates(
  startDate: string,
  endDate: string,
): Promise<ActivityCandidate[]> {
  const lastDate = lastCertifiableDate(endDate)
  const rows: Checkin[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data } = await http.get<PageResponse<Checkin> | null>('/checkins', {
      params: { page, size: PAGE_SIZE, sort: 'createdAt' },
    })
    const content = data?.content ?? []
    rows.push(...content.filter((c) => inRange(checkinWrittenDate(c), startDate, lastDate)))
    const last = content[content.length - 1]
    // 체크아웃을 남긴 날 최신순이라 기간보다 오래된 날짜가 나오면 더 읽지 않는다.
    if (content.length < PAGE_SIZE || (last && checkinWrittenDate(last) < startDate)) break
  }
  // 라벨(경험 기록의 할 일)은 기록마다 따로 읽지 않고 목록 API 를 쪽 단위로 읽어 모은다(최대 4번 요청).
  const tasks = new Map<number, string>()
  const needed = new Set(rows.map((c) => c.experienceId))
  try {
    for (let page = 0; page < MAX_PAGES && needed.size > 0; page++) {
      const data = await listExperiences({ page, size: PAGE_SIZE })
      for (const e of data.content) {
        if (needed.delete(e.id)) tasks.set(e.id, e.title?.trim() || e.task)
      }
      if (data.content.length < PAGE_SIZE) break
    }
  } catch {
    // 라벨을 못 읽어도 후보는 보여 준다(아래 기본 라벨).
  }
  return rows.map((c) => ({
    id: c.id,
    date: checkinWrittenDate(c),
    label:
      (c.experienceId !== undefined && tasks.get(c.experienceId)) ||
      `경험 기록 ${c.experienceId}번`,
  }))
}

/** 기간 안에 회고를 저장한(완료한) 내 실험. 날짜는 회고 저장일이다. */
export async function listExperimentCandidates(
  startDate: string,
  endDate: string,
): Promise<ActivityCandidate[]> {
  const lastDate = lastCertifiableDate(endDate)
  const rows: ActivityCandidate[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await listExperiments({ status: 'COMPLETED', page, size: PAGE_SIZE })
    for (const e of data.content) {
      const date = e.retrospective?.createdAt?.slice(0, 10) ?? ''
      if (inRange(date, startDate, lastDate)) rows.push({ id: e.id, date, label: e.task })
    }
    if (data.content.length < PAGE_SIZE) break
  }
  return rows
}

// --- 인증할 활동 종류 ---
export const ACTIVITY_TYPES: Option<ActivityType>[] = [
  { value: 'CHECKIN', label: '체크아웃' },
  { value: 'EXPERIMENT', label: '실험' },
]

export const activityTypeLabel = (value: string): string =>
  ACTIVITY_TYPES.find((t) => t.value === value)?.label ?? value
