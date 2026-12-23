import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { toApiError } from '@/api/http'
import { getJobRole } from '@/api/jobRoles'
import type { ApiError } from '@/types/api'
import type { JobRole } from '@/types/jobRole'

/** S-18 직무 상세의 직무 정보(공개). 내 기록과 공고 숫자는 features/jobDetail 이 따로 읽는다. */
export function useJobDetail() {
  const route = useRoute()
  const id = computed(() => String(route.params.id))
  const role = ref<JobRole | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  let roleSeq = 0
  async function load() {
    const seq = ++roleSeq
    loading.value = true
    error.value = null
    try {
      const data = await getJobRole(id.value)
      if (seq !== roleSeq) return
      role.value = data
    } catch (e) {
      if (seq !== roleSeq) return
      role.value = null
      error.value = toApiError(e)
    } finally {
      if (seq === roleSeq) loading.value = false
    }
  }

  watch(
    id,
    () => {
      if (route.name !== 'JobDetail') return
      role.value = null
      load()
    },
    { immediate: true },
  )

  return { role, loading, error, load }
}
