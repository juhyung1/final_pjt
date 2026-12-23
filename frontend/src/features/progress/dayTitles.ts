import type { Experience } from '@/types/experience'
import { experienceTitle } from '@/utils/experienceTitle'

/** 날짜 → 그날 기록 제목들. 잔디 칸의 말풍선이 쓴다. */
export function titlesByDate(experiences: Experience[]): Map<string, string[]> {
  const titles = new Map<string, string[]>()
  for (const item of experiences)
    titles.set(item.doneDate, [...(titles.get(item.doneDate) ?? []), experienceTitle(item)])
  return titles
}
