import { ref, watch } from 'vue'
import { toApiError } from '@/api/http'
import { getRequirementStats, listPostings } from '@/api/postings'
import type { ApiError } from '@/types/api'
import type { RequirementStats } from '@/types/posting'
import { careerShares, type CareerShares } from '../jobFit'

/** 우리 사이트 공고에서 본 직무: 요구 역량 비율과 열린 공고의 경력 조건. 공개 API 라 비회원도 본다. */
export function useJobMarket(getJobRoleId: () => number) {
  const stats = ref<RequirementStats | null>(null)
  const openCount = ref<number | null>(null)
  const careers = ref<CareerShares | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  let seq = 0

  async function load() {
    const mySeq = ++seq
    const jobRoleId = String(getJobRoleId())
    // 건수만 쓰므로 한 건씩만 받는다
    const count = async (career?: string) =>
      (await listPostings({ jobRoleId, career, size: 1 })).totalElements
    stats.value = null
    openCount.value = null
    careers.value = null
    error.value = null
    loading.value = true
    try {
      const [requirement, total, newcomer, experienced] = await Promise.all([
        getRequirementStats(jobRoleId),
        count(),
        count('NEWCOMER'),
        count('EXPERIENCED'),
      ])
      if (mySeq !== seq) return
      stats.value = requirement
      openCount.value = total
      careers.value = careerShares(total, newcomer, experienced)
    } catch (e) {
      if (mySeq === seq) error.value = toApiError(e)
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }
  watch(getJobRoleId, load, { immediate: true })

  return { stats, openCount, careers, loading, error, load }
}
