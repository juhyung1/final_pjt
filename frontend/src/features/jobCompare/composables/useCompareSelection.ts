import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import type { JobRole } from '@/types/jobRole'
import {
  compareButtonState,
  compareLocation,
  isSelectionLocked,
  toggleSelection,
  type SelectedJob,
} from '../jobCompareRules'

/**
 * S-17 직무 목록의 "비교할 직무 고르기". 정확히 두 개를 고르면 "직무 비교"가 켜지고 S-39 로 간다.
 * 고른 직무는 이름까지 들고 있어서, 검색으로 카드가 사라져도 비교 막대에서 빼거나 바꿀 수 있다.
 * 비회원도 고를 수는 있지만 버튼은 꺼지고 "로그인하면 쓸 수 있어요"를 보인다(서버가 회원 전용이다).
 */
export function useCompareSelection() {
  const router = useRouter()
  const route = useRoute()
  const auth = useAuthStore()
  const selected = ref<SelectedJob[]>([])

  const state = computed(() => compareButtonState(selected.value.length, auth.isLoggedIn))
  const loginTarget = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

  function isSelected(id: number) {
    return selected.value.some((s) => s.id === id)
  }

  function isLocked(id: number) {
    return isSelectionLocked(selected.value, id)
  }

  function toggle(job: Pick<JobRole, 'id' | 'name'>) {
    selected.value = toggleSelection(selected.value, { id: job.id, name: job.name })
  }

  function remove(id: number) {
    selected.value = selected.value.filter((s) => s.id !== id)
  }

  function clear() {
    selected.value = []
  }

  function go() {
    if (state.value !== 'READY') return
    const [first, second] = selected.value
    const to = compareLocation(first.id, second.id)
    if (to) router.push(to)
  }

  return { selected, state, loginTarget, isSelected, isLocked, toggle, remove, clear, go }
}
