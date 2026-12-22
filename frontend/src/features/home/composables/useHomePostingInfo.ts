import { ref, watch } from 'vue'
import { listPostings } from '@/api/postings'
import type { HomePosting } from '@/types/home'

export interface HomePostingInfo {
  /** 요구 역량 중 내 기록에 근거가 있는 비율(0~100). 확정된 요구 역량이 없으면 null. */
  matchPercent: number | null
  skills: string[]
}

const MAX_SKILLS = 3

/**
 * 홈 "관심 공고"의 기록 일치율과 기술 이름. 홈 응답에 없고 일치율은 추천순 목록에서만 오므로, 공고 제목으로 좁혀 찾는다.
 * 실시간 공공기관 공고는 요구 역량이 없어 묻지 않는다. 실패하면 그 공고의 숫자만 비운다.
 */
export function useHomePostingInfo(postings: () => HomePosting[]) {
  const info = ref<Record<number, HomePostingInfo>>({})

  async function load(item: HomePosting) {
    const { content } = await listPostings({
      keyword: item.title,
      includeExpired: true,
      sort: 'recommended',
      size: 50,
    })
    const found = content.find((posting) => posting.id === item.id)
    if (!found) return
    const skills = found.requirements.map((r) => r.skillName).filter(Boolean)
    info.value[item.id] = {
      matchPercent: found.matchRate === null ? null : Math.round(found.matchRate * 100),
      skills: [...new Set(skills)].slice(0, MAX_SKILLS),
    }
  }

  watch(
    postings,
    (items) => {
      for (const item of items) if (!item.livePostingId) load(item).catch(() => undefined)
    },
    { immediate: true },
  )

  return info
}
