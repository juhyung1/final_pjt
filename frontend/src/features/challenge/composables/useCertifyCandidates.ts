import { computed, ref, watch, type Ref } from 'vue'
import { listCheckinCandidates, listExperimentCandidates } from '@/api/challengeView'
import { toApiError } from '@/api/http'
import type {
  ActivityCandidate,
  ActivityType,
  ChallengeDetail,
  Certification,
} from '@/types/challenge'

/**
 * S-27 "활동 인증"에서 고를 수 있는 활동 후보. 챌린지·인증 가능 여부·활동 종류가 바뀔 때만 후보를 다시 읽는다
 * (참여·인증 같은 변경 요청 뒤 상세를 새로 읽는 것으로는 부르지 않는다). 이미 인증한 활동은 선택지에서 뺀다.
 */
export function useCertifyCandidates(
  challenge: Ref<ChallengeDetail | null>,
  canCertify: Ref<boolean>,
  certifications: Ref<Certification[]>,
) {
  const activityType = ref<ActivityType>('CHECKIN')
  const selected = ref('')
  const candidates = ref<ActivityCandidate[]>([])
  const candidatesLoading = ref(false)
  const candidatesError = ref('')

  const certifiedKeys = computed(
    () => new Set(certifications.value.map((c) => `${c.activityType}:${c.activityId}`)),
  )
  // 이미 인증한 활동은 선택지에서 뺀다(같은 활동은 한 번만 인증된다).
  const options = computed(() =>
    candidates.value.filter((c) => !certifiedKeys.value.has(`${activityType.value}:${c.id}`)),
  )

  let candidateSeq = 0
  async function loadCandidates() {
    const seq = ++candidateSeq
    candidates.value = []
    selected.value = ''
    candidatesError.value = ''
    const current = challenge.value
    if (!current || !canCertify.value) {
      candidatesLoading.value = false
      return
    }
    candidatesLoading.value = true
    try {
      const fetchCandidates =
        activityType.value === 'CHECKIN' ? listCheckinCandidates : listExperimentCandidates
      const rows = await fetchCandidates(current.startDate, current.endDate)
      if (seq !== candidateSeq) return
      candidates.value = rows
    } catch (e) {
      if (seq !== candidateSeq) return
      candidatesError.value = toApiError(e).message
    } finally {
      if (seq === candidateSeq) candidatesLoading.value = false
    }
  }

  watch(
    () => `${challenge.value?.id}|${canCertify.value}|${activityType.value}`,
    loadCandidates,
    { immediate: true },
  )

  return {
    activityType,
    selected,
    options,
    candidatesLoading,
    candidatesError,
    loadCandidates,
  }
}
