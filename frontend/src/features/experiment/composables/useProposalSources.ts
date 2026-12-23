import { reactive, watch, type Ref } from 'vue'
import { getExperience } from '@/api/experiences'
import { getPosting } from '@/api/postings'
import type { Proposal } from '@/types/experiment'
import { firstExperienceId } from '@/utils/proposalEvidence'

/**
 * 제안 응답에 없는 이름 두 가지를 근거의 id 로 읽는다.
 *  - 제안의 분류: 첫 근거 경험에 달린 첫 역량 이름(GET /experiences/{id})
 *  - 공고 근거의 이름: "회사 · 공고 이름"(GET /postings/{id})
 * 같은 id 는 한 번만 읽는다. 못 읽으면 빈 문자열로 두고, 화면은 번호만 보인다(제안 자체는 막지 않는다).
 */
export function useProposalSources(proposals: Ref<Proposal[]>) {
  const competencyNames = reactive(new Map<number, string>())
  const postingNames = reactive(new Map<number, string>())
  const requested = new Set<string>()

  async function fill(
    kind: string,
    names: Map<number, string>,
    id: number,
    read: (id: number) => Promise<string>,
  ) {
    const key = `${kind}-${id}`
    if (requested.has(key)) return
    requested.add(key)
    try {
      names.set(id, await read(id))
    } catch {
      names.set(id, '')
      requested.delete(key) // 다음에 제안을 다시 받으면 한 번 더 읽어 본다
    }
  }

  const readCompetency = async (id: number) => (await getExperience(id)).competencies[0]?.name ?? ''
  const readPosting = async (id: number) => {
    const posting = await getPosting(id)
    return [posting.company, posting.title].filter(Boolean).join(' · ')
  }

  watch(
    proposals,
    (list) => {
      for (const { evidence } of list) {
        const experienceId = firstExperienceId(evidence)
        if (experienceId !== null) {
          void fill('experience', competencyNames, experienceId, readCompetency)
        }
        for (const { postingId } of evidence) {
          if (postingId !== null) void fill('posting', postingNames, postingId, readPosting)
        }
      }
    },
    { immediate: true },
  )

  function competencyOf(proposal: Proposal): string {
    const id = firstExperienceId(proposal.evidence)
    return id === null ? '' : (competencyNames.get(id) ?? '')
  }

  return { competencyOf, postingNames }
}
