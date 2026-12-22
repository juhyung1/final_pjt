// 홈(S-05) 카드가 쓰는 순수 함수. 화면(Vue)·네트워크 코드가 없어 node 테스트가 읽는다.
import type { Schedule } from '@/types/schedule'
import { deadlineTone, type DeadlineTone } from '../../utils/deadlineTone.ts'
import { timeLabel, weekdayOf } from '../../utils/homeDates.ts'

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
