import { listExperiences } from '@/api/experiences'
import type { Experience } from '@/types/experience'

// 백엔드 ExperienceService 가 size 1~50 만 받는다(100 을 보내면 400 INVALID_PAGE). 쪽당 50, 최대 10쪽(500건)까지 읽는다.
const PAGE_SIZE = 50
const MAX_PAGES = 10

/** 내 경험 기록을 최신순으로 모두 읽는다(진행 기록·마이페이지의 잔디). */
export async function loadExperiences(): Promise<Experience[]> {
  const rows: Experience[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const data = await listExperiences({ page, size: PAGE_SIZE })
    rows.push(...data.content)
    if (data.content.length < PAGE_SIZE) break
  }
  return rows
}
