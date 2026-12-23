import { computed, ref, watch } from 'vue'
import { toApiError } from '@/api/http'
import { getGap } from '@/api/postings'
import { useAuthStore } from '@/stores/auth'
import type { ApiError } from '@/types/api'
import type { Gap, Posting } from '@/types/posting'
import { matchRows } from '../postingMatch'

/** 공고 상세 "내 기록 일치"의 상태. 회원이고 셀 수 있는 요구 역량이 있을 때만 경험 공백을 부른다(공개 화면 규칙). */
export function usePostingMatch(getPosting: () => Posting) {
  const auth = useAuthStore()
  const gap = ref<Gap | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  const hasCountable = computed(() =>
    getPosting().requirements.some((item) => item.competencyId !== null),
  )

  let seq = 0
  async function load() {
    const mySeq = ++seq
    gap.value = null
    error.value = null
    loading.value = false
    const roleId = getPosting().jobRoleId
    if (!auth.isLoggedIn || !hasCountable.value || !roleId) return
    loading.value = true
    try {
      const data = await getGap(roleId)
      if (mySeq === seq) gap.value = data
    } catch (e) {
      if (mySeq === seq) error.value = toApiError(e)
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }
  watch([() => getPosting().id, () => auth.isLoggedIn], load, { immediate: true })

  const rows = computed(() => (gap.value ? matchRows(getPosting().requirements, gap.value) : []))
  const matched = computed(() => rows.value.filter((row) => row.matched).length)
  return { auth, loading, error, hasCountable, rows, matched, load }
}
