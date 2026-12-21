import { computed, onMounted, reactive, ref, toRefs } from 'vue'
import { toApiError } from '@/api/http'
import {
  DEFAULT_EXPIRY_DAYS,
  SHARE_PAGE_SIZE,
  buildShareUrl,
  dateTimeText,
  emptyListState,
  extendShare,
  getShareUrl,
  hasMoreShares,
  listMyShares,
  renewShare,
  revokeShare,
  runLoad,
  runLoadMore,
  shareErrorMessage,
} from '@/api/shares'
import { useToast } from '@/features/notification/composables/useToast'
import { copyAfterFetch, copyText } from '@/utils/copyText'
import type { ShareItem, ShareLink } from '@/types/share'

/**
 * S-31 공유 관리의 상태: 목록(더 보기 포함)·회수·링크 다시 만들기.
 * 목록 상태와 "겹친 요청" 규칙(전체 새로고침이 진행 중이던 더 보기를 버리고 상태를 되돌린다)은 api/shareFlows.ts 에 있다.
 * 링크는 화면에 보이지 않는다. 복사는 서버에서 주소를 받아 바로 클립보드로 보내고, 연장은 같은 링크의 기간을 늘린다.
 * 복사할 수 없는 예전 링크는 다시 만들기가 옛 링크를 닫고 새 링크를 한 번 보여 준다.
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
  // 복사에 실패해 받아 둔 주소(두 번째 눌림에서 쓴다). 화면에는 보이지 않고, 목록을 새로 받으면 버린다.
  const retryCopy = ref<{ id: number; url: string } | null>(null)
  const retryCopyId = computed(() => retryCopy.value?.id ?? null)
  const load = () => {
    retryCopy.value = null
    return runLoad(state, fetchPage, toApiError)
  }
  const loadMore = () => runLoadMore(state, fetchPage, toApiError)

  // ---- 복사·연장 (토스트로 알린다) ----
  const { showToast } = useToast()
  const busyId = ref<number | null>(null)

  async function onCopy(item: ShareItem) {
    if (busyId.value !== null) return
    // 클릭 직후(await 전)에 클립보드 쓰기를 시작해야 Safari 가 사용자 동작으로 인정한다.
    const pending = retryCopy.value?.id === item.id ? retryCopy.value.url : null
    if (pending) {
      // 두 번째 눌림: 이미 받아 둔 주소를 바로 복사한다
      const ok = await copyText(pending)
      if (ok) retryCopy.value = null
      showCopyResult(ok)
      return
    }
    busyId.value = item.id
    try {
      const { copied, text } = await copyAfterFetch(getShareUrl(item.id, window.location.origin))
      if (!copied) retryCopy.value = { id: item.id, url: text }
      showCopyResult(copied)
    } catch (e) {
      const err = toApiError(e)
      showToast({ title: '복사하지 못했어요', description: shareErrorMessage(err), icon: 'ai-fail', placement: 'content' })
      if (err.code === 'SHARE_NOT_FOUND' || err.code === 'SHARE_NOT_OPEN') load()
    } finally {
      busyId.value = null
    }
  }

  function showCopyResult(copied: boolean) {
    if (copied) {
      showToast({ title: '링크를 복사했어요', icon: 'ai-success', placement: 'content' })
    } else {
      showToast({
        title: '복사하지 못했어요',
        description: '버튼이 "다시 눌러 복사"로 바뀌었어요. 한 번 더 눌러 주세요.',
        icon: 'ai-fail',
        placement: 'content',
      })
    }
  }

  async function onExtend(item: ShareItem, days: number) {
    if (busyId.value !== null) return
    busyId.value = item.id
    try {
      const result = await extendShare(item.id, days)
      showToast({
        title: `${days}일 연장했어요`,
        description: `${dateTimeText(result.expiresAt)}까지 열려 있어요.`,
        icon: 'ai-success',
        placement: 'content',
      })
      await load()
    } catch (e) {
      const err = toApiError(e)
      showToast({ title: '연장하지 못했어요', description: shareErrorMessage(err), icon: 'ai-fail', placement: 'content' })
      if (err.code === 'SHARE_NOT_FOUND' || err.code === 'SHARE_REVOKED') load()
    } finally {
      busyId.value = null
    }
  }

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
    busyId,
    retryCopyId,
    onCopy,
    onExtend,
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
