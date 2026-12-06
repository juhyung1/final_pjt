import { computed, ref, watch, type Ref } from 'vue'
import { listFollowUsers } from '@/api/follows'
import { toApiError } from '@/api/http'
import type { FollowListKind, FollowUser } from '@/types/follow'

/**
 * 공개 프로필 오른쪽 "팔로워 / 팔로잉" 목록. 탭(kind)마다 쪽 단위로 읽고 "더 보기"로 이어 붙인다.
 * userId 가 바뀌거나 reload() 를 부르면 처음부터 다시 읽는다. 나머지 탭은 열 때 읽는다.
 */
export function useFollowList(userId: Ref<number | null>) {
  const kind = ref<FollowListKind>('followers')
  const items = ref<FollowUser[]>([])
  const total = ref(0)
  const page = ref(0)
  const loading = ref(false)
  const error = ref('')
  let seq = 0

  const hasMore = computed(() => !loading.value && items.value.length < total.value)

  async function load(next: number) {
    if (userId.value === null) return
    const mine = ++seq
    loading.value = true
    error.value = ''
    try {
      const result = await listFollowUsers(kind.value, userId.value, next)
      if (mine !== seq) return
      items.value = next === 0 ? result.content : [...items.value, ...result.content]
      total.value = result.totalElements
      page.value = next
    } catch (e) {
      if (mine !== seq) return
      error.value = toApiError(e).message
    } finally {
      if (mine === seq) loading.value = false
    }
  }

  // 다시 읽는 동안 이전 목록은 그대로 둔다(깜빡이지 않게). 회원이나 탭이 바뀌면 비우고 읽는다.
  const reload = () => load(0)
  watch(
    [userId, kind],
    () => {
      items.value = []
      total.value = 0
      void reload()
    },
    { immediate: true },
  )

  return {
    kind,
    items,
    total,
    loading,
    error,
    hasMore,
    reload,
    loadMore: () => load(page.value + 1),
  }
}
