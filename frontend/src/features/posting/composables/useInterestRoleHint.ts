import { computed, ref, watch, type Ref } from 'vue'
import { getMyInterestRoleIds } from '@/api/postings'
import { showInterestRoleHint } from '@/api/postingListRules'

/**
 * S-19 추천순 안내(master PR #272, WT-01): 관심 직무가 없으면 추천순이 일치율 순서와 같아 보이니
 * "관심 직무 고르기"로 안내한다. 추천순 + 로그인일 때 한 번만 관심 직무를 읽는다.
 */
export function useInterestRoleHint(sort: Ref<string>, isLoggedIn: Ref<boolean>) {
  const interestRoleIds = ref<number[] | null>(null)

  watch(
    () => sort.value === 'recommended' && isLoggedIn.value,
    async (needed) => {
      if (!needed || interestRoleIds.value !== null) return
      try {
        interestRoleIds.value = await getMyInterestRoleIds()
      } catch {
        // 안내용이라 실패하면 안내만 보이지 않는다.
      }
    },
    { immediate: true },
  )

  return computed(() =>
    showInterestRoleHint({
      sort: sort.value,
      isLoggedIn: isLoggedIn.value,
      interestRoleIds: interestRoleIds.value,
    }),
  )
}
