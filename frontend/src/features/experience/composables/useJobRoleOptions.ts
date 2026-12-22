import { ref } from 'vue'
import { listJobRoles } from '@/api/jobRoles'
import type { JobRoleOption } from '@/types/experience'

/** 체크아웃의 관련 직무 선택지. 읽는 동안과 실패를 선택 칸이 알 수 있게 함께 돌려준다. */
export function useJobRoleOptions() {
  const roles = ref<JobRoleOption[]>([])
  const rolesError = ref('')
  const rolesLoading = ref(false)

  async function loadRoles() {
    rolesError.value = ''
    rolesLoading.value = true
    try {
      roles.value = await listJobRoles()
    } catch {
      rolesError.value = '직무 목록을 불러오지 못했어요.'
    } finally {
      rolesLoading.value = false
    }
  }

  return { roles, rolesError, rolesLoading, loadRoles }
}
