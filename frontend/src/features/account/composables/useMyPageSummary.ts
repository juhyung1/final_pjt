import { computed, ref, watch } from 'vue'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import { getMyAccount } from '@/api/users'
import { accountLabel } from '@/utils/accountLabel'

// 관심 직무를 저장하면 올라간다. 마이페이지 왼쪽 상자가 보고 직무 이름을 다시 읽는다.
const rolesVersion = ref(0)
export const noteRolesSaved = () => {
  rolesVersion.value += 1
}

/** 마이페이지 왼쪽 "내 정보" 상자의 이메일과 관심 직무 이름. 못 읽으면 그 줄만 비운다(탭 안의 화면은 자기 오류를 따로 보인다). */
export function useMyPageSummary() {
  const email = ref('')
  const roleIds = ref<number[]>([])
  const roleNames = ref(new Map<number, string>())
  const loaded = ref(false)
  const interestRoles = computed(() =>
    roleIds.value.map((id) => roleNames.value.get(id)).filter((name) => name !== undefined),
  )

  async function load() {
    try {
      const [account, roles] = await Promise.all([getMyAccount(), listJobRoles()])
      email.value = account.email || accountLabel(account.loginId)
      roleIds.value = account.jobRoleIds
      roleNames.value = new Map(roles.map((role) => [role.id, role.name]))
      loaded.value = true
    } catch (e) {
      toApiError(e) // 읽은 오류로 표시해 공통 오류 알림이 겹치지 않게 한다
    }
  }

  watch(rolesVersion, load, { immediate: true })
  return { email, interestRoles, loaded }
}
