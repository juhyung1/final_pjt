import { ref, watch, type WatchSource } from 'vue'
import { findCheckinExperiences } from '@/api/checkins'
import type { Briefing, BriefingEvidence } from '@/types/analysis'

/**
 * 브리핑 근거 칩이 이어질 경험 기록 id 를 찾는다. 경험(EXP-n)은 id 가 이미 있고,
 * 체크아웃(CHK-n)은 브리핑 결과에 체크아웃 id 만 있어서 내 체크아웃 목록을 쪽 단위로 읽어 잇는다.
 * 못 찾은 체크아웃(지워짐·오류)은 링크 없이 이름만 보인다.
 */
export function useBriefingLinks(briefing: WatchSource<Briefing | null>) {
  const checkinExperience = ref<Record<number, number>>({})
  let seq = 0

  watch(
    briefing,
    async (value) => {
      const current = ++seq
      if (!value) {
        checkinExperience.value = {}
        return
      }
      const ids = [
        ...new Set(
          value.claims
            .flatMap((claim) => claim.evidences.map((e) => e.checkinId))
            .filter((id): id is number => id !== null),
        ),
      ]
      if (!ids.length) {
        checkinExperience.value = {}
        return
      }
      let found = new Map<number, number>()
      try {
        found = await findCheckinExperiences(ids)
      } catch {
        // 링크만 못 거는 것이라 브리핑은 그대로 보여 준다.
      }
      if (current !== seq) return
      checkinExperience.value = Object.fromEntries(found)
    },
    { immediate: true },
  )

  function experienceIdOf(evidence: BriefingEvidence): number | null {
    if (evidence.experienceId !== null) return evidence.experienceId
    if (evidence.checkinId !== null) return checkinExperience.value[evidence.checkinId] ?? null
    return null
  }

  return { experienceIdOf }
}
