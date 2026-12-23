// 홈(S-05) 카드가 쓰는 순수 함수. 화면(Vue)·네트워크 코드가 없어 node 테스트가 읽는다.
import type { RawChallengeSummary } from '@/types/challenge'
import type { Schedule } from '@/types/schedule'
import { APPLICATION_STATUSES } from '../../api/applicationRules.ts'
import { statusCounts } from '../application/applicationBoard.ts'
import { deadlineTone, type DeadlineTone } from '../../utils/deadlineTone.ts'
import { timeLabel, weekdayOf } from '../../utils/homeDates.ts'
import type { TrendSeries } from './homeTrend.ts'

/** 지원 단계 하나의 개수. */
export interface HomeApplicationCount {
  value: string
  label: string
  count: number
}

/** 내 지원 상태를 단계별로 센다. 지원 흐름 순서이고, 남긴 상태가 하나도 없으면 빈 배열이다. */
export function applicationCounts(
  items: Parameters<typeof statusCounts>[0],
): HomeApplicationCount[] {
  if (!items.length) return []
  const counts: Record<string, number | undefined> = statusCounts(items)
  return APPLICATION_STATUSES.map(({ value, label }) => ({
    value,
    label,
    count: counts[value] ?? 0,
  }))
}

/** 홈에 보일 챌린지 하나. percent 는 목표를 넘겨도 100 이다. */
export interface HomeChallenge {
  id: number
  title: string
  achieved: number
  target: number
  percent: number
}

/** 참여 중이고 오늘 진행 중인 챌린지 하나. 목표를 못 채운 것이 먼저, 그다음 먼저 끝나는 것이 먼저다. */
export function currentChallenge(
  items: RawChallengeSummary[],
  today: string,
): HomeChallenge | null {
  const [first] = items
    .filter(
      (c) =>
        c.joined === true &&
        (c.targetCount ?? 0) > 0 &&
        (c.startDate ?? today) <= today &&
        (c.endDate ?? today) >= today,
    )
    .map((c) => ({ ...c, achieved: c.achieved ?? 0, target: c.targetCount ?? 0 }))
    .sort(
      (a, b) =>
        Number(a.achieved >= a.target) - Number(b.achieved >= b.target) ||
        (a.endDate ?? '9999').localeCompare(b.endDate ?? '9999'),
    )
  if (!first) return null
  const { id, achieved, target } = first
  return {
    id,
    title: first.title ?? '',
    achieved,
    target,
    percent: Math.min(100, Math.round((achieved / target) * 100)),
  }
}

/** 직무 희망 카드 미리보기: 내 관심 직무 중 점수가 있는 것 최대 2개. 순위를 매기지 않으므로 직무 순서 그대로다. */
export function rolePreview(
  series: TrendSeries[],
  roleIds: number[],
): { id: number; name: string; score: number }[] {
  return series
    .flatMap(({ id, name, latest }) =>
      roleIds.includes(id) && latest !== null ? [{ id, name, score: latest }] : [],
    )
    .slice(0, 2)
}

/** 다가오는 일정 한 줄. dday 는 맨 앞에 크게 보이는 남은 날("D-3"), tone 은 그 색, date 는 "12/25 (금)". */
export interface HomeScheduleRow {
  key: string
  dday: string
  tone: DeadlineTone
  date: string
  title: string
  sub: string
}

/** 두 'YYYY-MM-DD' 사이의 일 수(to - from). */
export function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

function dayLeftText(left: number): string {
  return left === 0 ? 'D-day' : `D-${left}`
}

/**
 * 오늘 이후 일정을 날짜 순으로 묶어 N줄로 만든다. 같은 날 일정이 둘 이상이면 "일정 N개 / 첫 일정 외 N-1개" 한 줄이다.
 * 공고 마감은 "스크랩한 공고"(공고에 연결된 것) 또는 "공고 마감", 그 밖은 시각(없으면 "시간 미정").
 */
export function upcomingRows(items: Schedule[], today: string, limit = 3): HomeScheduleRow[] {
  const byDate = new Map<string, Schedule[]>()
  for (const item of [...items].sort(
    (a, b) =>
      a.scheduleDate.localeCompare(b.scheduleDate) || a.scheduleTime.localeCompare(b.scheduleTime),
  )) {
    if (item.scheduleDate < today) continue
    byDate.set(item.scheduleDate, [...(byDate.get(item.scheduleDate) ?? []), item])
  }
  return [...byDate.entries()].slice(0, limit).flatMap(([date, list]) => {
    const [first] = list
    if (!first) return []
    const many = list.length > 1
    const left = dayDiff(today, date)
    const kind = first.postingId !== null || first.livePostingId ? '스크랩한 공고' : '공고 마감'
    return {
      key: `${date}-${first.id}`,
      dday: dayLeftText(left),
      tone: deadlineTone(left),
      date: `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} (${weekdayOf(date)})`,
      title: many ? `일정 ${list.length}개` : first.title,
      sub: many
        ? `${first.title} 외 ${list.length - 1}개`
        : first.type === 'DEADLINE'
          ? kind
          : timeLabel(first.scheduleTime) || '시간 미정',
    }
  })
}
