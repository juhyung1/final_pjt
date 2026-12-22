// 홈(S-05) 카드가 쓰는 순수 함수. 화면(Vue)·네트워크 코드가 없어 node 테스트가 읽는다.
import type { AnalysisScore } from '@/types/analysis'
import type { Schedule } from '@/types/schedule'
import { timeLabel, weekdayOf } from '../../utils/homeDates.ts'

/** 내 직무 분석 카드의 막대 한 줄. percent 는 0~100 정수. */
export interface HomeJobScore {
  id: number
  name: string
  percent: number
}

/** 다가오는 일정 한 줄. urgent 는 공고 마감(빨강 날짜 칸·글자). */
export interface HomeScheduleRow {
  key: string
  day: string
  weekday: string
  title: string
  sub: string
  urgent: boolean
}

/** 경험 점수가 높은 직무 상위 N개. 점수가 없는(미확인) 직무는 뺀다. */
export function topJobScores(scores: AnalysisScore[], limit = 3): HomeJobScore[] {
  return scores
    .filter((score) => score.experienceScore !== null)
    .sort((a, b) => (b.experienceScore ?? 0) - (a.experienceScore ?? 0))
    .slice(0, limit)
    .map((score) => ({
      id: score.jobRoleId,
      name: score.jobRoleName,
      percent: Math.min(100, Math.max(0, Math.round(score.experienceScore ?? 0))),
    }))
}

/** 두 'YYYY-MM-DD' 사이의 일 수(to - from). */
export function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

function dayLeftText(today: string, date: string): string {
  const left = dayDiff(today, date)
  return left === 0 ? 'D-day' : `D-${left}`
}

/**
 * 오늘 이후 일정을 날짜 순으로 묶어 N줄로 만든다. 같은 날 일정이 둘 이상이면 "일정 N개 / 첫 일정 외 N-1개" 한 줄이다.
 * 공고 마감은 "스크랩한 공고 · D-n"(공고에 연결된 것) 또는 "공고 마감 · D-n", 그 밖은 시각(없으면 "시간 미정").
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
    const urgent = !many && first.type === 'DEADLINE'
    const kind = first.postingId !== null || first.livePostingId ? '스크랩한 공고' : '공고 마감'
    return {
      key: `${date}-${first.id}`,
      day: String(Number(date.slice(8, 10))),
      weekday: weekdayOf(date),
      title: many ? `일정 ${list.length}개` : first.title,
      sub: many
        ? `${first.title} 외 ${list.length - 1}개`
        : urgent
          ? `${kind} · ${dayLeftText(today, date)}`
          : timeLabel(first.scheduleTime) || '시간 미정',
      urgent,
    }
  })
}
