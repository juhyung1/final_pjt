import { computed, onMounted, ref } from 'vue'
import { getLatestAnalysis } from '@/api/analyses'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import { getMyAccount } from '@/api/users'
import type { Analysis } from '@/types/analysis'
import type { ApiError } from '@/types/api'
import type { JobRole } from '@/types/jobRole'

/**
 * '내 직무' 허브. 새 API 없이 기존 세 개를 한 번에 읽는다:
 * GET /users/me(관심 직무 id), GET /job-roles(이름), GET /analyses/latest(없으면 null).
 */
export function useMyRoleHub() {
  const roles = ref<JobRole[]>([])
  const roleIds = ref<number[]>([])
  const analysis = ref<Analysis | null>(null)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)

  const interestRoles = computed(() => roles.value.filter((r) => roleIds.value.includes(r.id)))

  async function load() {
    loading.value = true
    error.value = null
    try {
      const [account, list, latest] = await Promise.all([
        getMyAccount(),
        listJobRoles(),
        getLatestAnalysis(),
      ])
      roleIds.value = account.jobRoleIds ?? []
      roles.value = list
      analysis.value = latest
      loaded.value = true
    } catch (e) {
      error.value = toApiError(e)
    } finally {
      loading.value = false
    }
  }

  onMounted(load)
  return { interestRoles, analysis, loading, loaded, error, load }
}
