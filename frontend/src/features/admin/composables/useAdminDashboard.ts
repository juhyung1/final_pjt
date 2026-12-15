import { onMounted, ref } from 'vue'
import { getAdminDashboard } from '@/api/adminDashboard'
import { toApiError } from '@/api/http'
import type { ApiError } from '@/types/api'
import type { AdminDashboard } from '@/types/admin'

/** 운영자 대시보드 상태(읽기 전용). 로딩·오류·다시 시도만 있다. */
export function useAdminDashboard() {
  const data = ref<AdminDashboard | null>(null)
  const loading = ref(true)
  const loadError = ref<ApiError | null>(null)

  async function load() {
    loading.value = true
    loadError.value = null
    try {
      data.value = await getAdminDashboard()
    } catch (error) {
      data.value = null
      loadError.value = toApiError(error)
    } finally {
      loading.value = false
    }
  }

  onMounted(load)
  return { data, loading, loadError, load }
}
