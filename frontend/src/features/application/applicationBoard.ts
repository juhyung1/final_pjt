import type { Application, ApplicationTarget } from '@/types/application'
import type { Schedule } from '@/types/schedule'

// 지원 관리(S-34 목록)의 순수 규칙. node 테스트가 직접 읽으므로 타입 import 만 쓴다.

/** 지원 관리의 공고 한 줄. 지원 상태와 다가오는 일정 중 하나는 반드시 있다. */
export interface ApplicationRow {
  key: string
  postingId: number | null
  livePostingId: number | null
  title: string
  company: string
  /** 지원 상태를 남기지 않고 일정만 있는 공고면 null */
  application: Application | null
  /** 이 공고에 연결한 다가오는 일정(가까운 순) */
  schedules: Schedule[]
}

interface PostingRef {
  postingId?: number | null
  livePostingId?: number | null
}

/** 등록 공고와 실시간 공고의 번호는 겹칠 수 있어 종류를 붙인다. 공고가 없으면 빈 글자. */
export function postingKey(item: PostingRef): string {
  if (item.livePostingId) return `live-${item.livePostingId}`
  return item.postingId ? `posting-${item.postingId}` : ''
}

export function applicationTarget(item: PostingRef): ApplicationTarget {
  return item.livePostingId ? { livePostingId: item.livePostingId } : Number(item.postingId)
}

/**
 * 지원 상태와 다가오는 일정을 공고마다 한 줄로 합친다.
 * 다음 일정이 가까운 공고가 먼저이고, 일정이 없는 공고는 지원 상태를 고친 순서(서버 순서) 그대로 뒤에 둔다.
 * 공고와 이어지지 않은 일정은 others 로 따로 돌려준다.
 */
export function applicationRows(
  applications: Application[],
  upcoming: Schedule[],
): { rows: ApplicationRow[]; others: Schedule[] } {
  const rows = new Map<string, ApplicationRow>()
  for (const application of applications) {
    const key = postingKey(application)
    rows.set(key, {
      key,
      postingId: application.postingId,
      livePostingId: application.livePostingId ?? null,
      title: application.title,
      company: application.company,
      application,
      schedules: [],
    })
  }
  const others: Schedule[] = []
  for (const schedule of upcoming) {
    const key = postingKey(schedule)
    if (!key) {
      others.push(schedule)
      continue
    }
    let row = rows.get(key)
    if (!row) {
      row = {
        key,
        postingId: schedule.postingId,
        livePostingId: schedule.livePostingId ?? null,
        title: schedule.postingTitle || schedule.title,
        company: schedule.company,
        application: null,
        schedules: [],
      }
      rows.set(key, row)
    }
    row.schedules.push(schedule)
  }
  const at = (schedule: Schedule | undefined) =>
    schedule ? `${schedule.scheduleDate} ${schedule.scheduleTime ?? ''}` : '9999'
  for (const row of rows.values()) row.schedules.sort((a, b) => (at(a) < at(b) ? -1 : 1))
  const sorted = [...rows.values()]
    .map((row, index) => ({ row, index, at: at(row.schedules[0]) }))
    .sort((a, b) => (a.at === b.at ? a.index - b.index : a.at < b.at ? -1 : 1))
    .map((item) => item.row)
  return { rows: sorted, others }
}

/** 상태별 건수. 빈 값('')은 지원 상태를 남긴 공고 전체다. */
export function statusCounts(applications: Application[]): Record<string, number> {
  const counts: Record<string, number> = { '': applications.length }
  for (const { status } of applications) counts[status] = (counts[status] ?? 0) + 1
  return counts
}
