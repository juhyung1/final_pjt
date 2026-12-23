import { computed, onMounted, ref } from 'vue'
import { deleteChallenge, listChallenges } from '@/api/challenges'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import type { ApiError } from '@/types/api'
import type { RawChallengeSummary } from '@/types/challenge'
import type { JobRole } from '@/types/jobRole'

/**
 * A-03 챌린지 등록 화면의 목록 쪽 상태: 챌린지·직무 목록 불러오기와 삭제(소프트, 확인창).
 * 목록은 서버 응답 그대로(RawChallengeSummary) 보여 준다.
 */
export function useAdminChallengeList() {
  const items = ref<RawChallengeSummary[]>([])
  const loading = ref(true)
  const loadError = ref<ApiError | null>(null)
  const jobRoles = ref<JobRole[]>([])

  async function load() {
    loading.value = true
    loadError.value = null
    try {
      const [challenges, roles] = await Promise.all([listChallenges(), listJobRoles()])
      items.value = challenges
      jobRoles.value = roles
    } catch (e) {
      loadError.value = toApiError(e)
    } finally {
      loading.value = false
    }
  }

  // 등록 직후: 직무 목록과 보던 표는 그대로 두고 챌린지 목록만 다시 읽는다.
  async function refresh() {
    try {
      items.value = await listChallenges()
    } catch (e) {
      loadError.value = toApiError(e)
    }
  }

  const deleteTarget = ref<RawChallengeSummary | null>(null)
  const deleting = ref(false)
  const deleteError = ref('')
  const confirmOpen = computed({
    get: () => deleteTarget.value !== null,
    set: (open: boolean) => {
      if (!open && !deleting.value) deleteTarget.value = null
    },
  })

  function askDelete(item: RawChallengeSummary) {
    deleteError.value = ''
    deleteTarget.value = item
  }

  async function confirmDelete() {
    const target = deleteTarget.value
    if (!target || deleting.value) return
    deleting.value = true
    deleteError.value = ''
    try {
      await deleteChallenge(target.id)
      items.value = items.value.filter((c) => c.id !== target.id)
      deleting.value = false
      deleteTarget.value = null
    } catch (e) {
      const err = toApiError(e)
      deleting.value = false
      if (err.status === 404) {
        items.value = items.value.filter((c) => c.id !== target.id)
        deleteTarget.value = null
      } else {
        deleteError.value = err.message
      }
    }
  }

  onMounted(load)

  return {
    items,
    loading,
    loadError,
    jobRoles,
    load,
    refresh,
    deleteTarget,
    deleting,
    deleteError,
    confirmOpen,
    askDelete,
    confirmDelete,
  }
}
