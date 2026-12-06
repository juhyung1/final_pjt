import { computed, onMounted, reactive, ref, toRefs } from 'vue'
import { toApiError } from '@/api/http'
import {
  DEFAULT_EXPIRY_DAYS,
  SHARE_PAGE_SIZE,
  buildShareUrl,
  emptyListState,
  hasMoreShares,
  listMyShares,
  renewShare,
  revokeShare,
  runLoad,
  runLoadMore,
  shareErrorMessage,
} from '@/api/shares'
import type { ShareItem, ShareLink } from '@/types/share'

/**
 * S-31 공유 관리의 상태: 목록(더 보기 포함)·회수·링크 다시 만들기.
 * 목록 상태와 "겹친 요청" 규칙(전체 새로고침이 진행 중이던 더 보기를 버리고 상태를 되돌린다)은 api/shareFlows.ts 에 있다.
 * 서버에는 토큰의 해시만 있어서 만든 링크를 다시 보여 줄 수 없다. 다시 만들기가 옛 링크를 닫고 새 링크를 한 번 보여 준다.
 */
export function useShareList() {
  const state = reactive(emptyListState())
  const { loading, loadError, paging, moreLoading, moreError } = toRefs(state)
  const items = computed(() => paging.value.items)
  const hasMore = computed(() => hasMoreShares(paging.value, SHARE_PAGE_SIZE))
  // 열린 개수는 받은 항목을 세지 않고 서버가 주는 전체 기준 값을 쓴다(50건을 넘으면 열린 링크가 다음 쪽에 있을 수 있다).
  const openCount = computed(() => paging.value.openCount)

  // 다시 만들어서 방금 받은 새 링크. 화면 상태에만 두고 닫거나 떠나면 사라진다.
  const revealed = ref<ShareLink | null>(null)

  const fetchPage = (page: number) => listMyShares({ page, size: SHARE_PAGE_SIZE })
  const load = () => runLoad(state, fetchPage, toApiError)
  const loadMore = () => runLoadMore(state, fetchPage, toApiError)

  // ---- 회수 ----
  const revokeTarget = ref<ShareItem | null>(null)
  const revokeOpen = computed({
    get: () => revokeTarget.value !== null,
    set: (value: boolean) => {
      if (!value) revokeTarget.value = null
    },
  })
  const revoking = ref(false)
  const revokeError = ref('')

  function askRevoke(item: ShareItem) {
    revokeError.value = ''
    revokeTarget.value = item
  }

  async function onRevoke() {
    if (revoking.value || !revokeTarget.value) return
    revoking.value = true
    revokeError.value = ''
    try {
      await revokeShare(revokeTarget.value.id)
      revokeTarget.value = null
      await load()
    } catch (e) {
      const err = toApiError(e)
      revokeError.value = shareErrorMessage(err)
      // 이미 지워졌다면 목록이 낡은 것이다
      if (err.code === 'SHARE_NOT_FOUND') load()
    } finally {
      revoking.value = false
    }
  }

  // ---- 다시 만들기 ----
  const renewTarget = ref<ShareItem | null>(null)
  const renewOpen = computed({
    get: () => renewTarget.value !== null,
    set: (value: boolean) => {
      if (!value) renewTarget.value = null
    },
  })
  const renewDays = ref<number | string>(DEFAULT_EXPIRY_DAYS)
  const renewing = ref(false)
  const renewError = ref('')

  function askRenew(item: ShareItem) {
    renewError.value = ''
    renewDays.value = DEFAULT_EXPIRY_DAYS
    renewTarget.value = item
  }

  async function onRenew() {
    if (renewing.value || !renewTarget.value) return
    renewing.value = true
    renewError.value = ''
    try {
      const result = await renewShare(renewTarget.value.id, renewDays.value)
      revealed.value = {
        url: buildShareUrl(result.sharePath, window.location.origin),
        expiresAt: result.expiresAt,
      }
      renewTarget.value = null
      await load()
    } catch (e) {
      const err = toApiError(e)
      renewError.value = shareErrorMessage(err)
      if (err.code === 'SHARE_NOT_FOUND') load()
    } finally {
      renewing.value = false
    }
  }

  onMounted(load)

  return {
    items,
    loading,
    loadError,
    moreLoading,
    moreError,
    hasMore,
    openCount,
    revealed,
    load,
    loadMore,
    revokeOpen,
    revoking,
    revokeError,
    askRevoke,
    onRevoke,
    renewOpen,
    renewDays,
    renewing,
    renewError,
    askRenew,
    onRenew,
  }
}
