import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { toApiError } from '@/api/http'
import { getMyTeam, listShares } from '@/api/teams'
import {
  SHARE_PAGE_SIZE,
  TEAM_LEFT_TOAST,
  appendSharePage,
  emptySharePaging,
  hasMoreShares,
  needsMoreSharesFor,
} from '@/api/teamRules'
import { useToast } from '@/features/notification/composables/useToast'
import { sharedItemIdFromHash } from '@/features/notification/notificationView'
import { joinedTeam } from '@/features/team/joinedTeam'
import type { ApiError } from '@/types/api'
import type { Team } from '@/types/team'

/**
 * S-30 팀 화면의 상태. 팀이 없으면(GET /teams/me 가 200 빈 본문 또는 옛 404 NOT_IN_TEAM → getMyTeam 이 null) 팀 만들기·합류를 보이고,
 * 있으면 팀 정보와 팀에 공유된 작업(내 것 포함)을 쪽 단위로 이어서 받는다. 피드백은 공유 한 줄(TeamSharedItem)이 직접 불러온다.
 */
export function useTeamPage() {
  // 알림 링크(`/team#shared-{경험 id}`)가 가리키는 공유 줄. 첫 쪽(20건)에 없으면 찾을 때까지 다음 쪽을 이어서 받는다.
  const route = useRoute()
  const wantedShareId = computed(() => sharedItemIdFromHash(route.hash))

  const loading = ref(true)
  const loadError = ref<ApiError | null>(null)
  const team = ref<Team | null>(null)
  const { showToast } = useToast()

  // 공유 목록: 받은 항목과 "다음에 요청할 쪽 번호"를 함께 들고 있다(teamRules.appendSharePage).
  const paging = ref(emptySharePaging())
  const shares = computed(() => paging.value.items)
  const shareTotal = computed(() => paging.value.total)
  const hasMore = computed(() => hasMoreShares(paging.value, SHARE_PAGE_SIZE))
  const sharesLoading = ref(false)
  const sharesError = ref<ApiError | null>(null)

  // 번호표: 팀이 바뀌거나 다시 불러온 뒤에 도착한 옛 응답은 버린다.
  let seq = 0
  async function load() {
    const mySeq = ++seq
    loading.value = true
    loadError.value = null
    try {
      const mine = await getMyTeam()
      if (mySeq !== seq) return
      team.value = mine
      paging.value = emptySharePaging()
      if (mine) loadShares()
    } catch (e) {
      if (mySeq !== seq) return
      loadError.value = toApiError(e)
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }

  // 다음 쪽 번호는 중복을 뺀 항목 수로 계산하지 않고 따로 들고 있다. 목록이 중간에 바뀌어 쪽이 겹쳐도
  // (겹친 항목은 한 번만 남는다) 다음 "더 보기"는 항상 다음 쪽을 부른다. 실패하면 번호가 그대로라 같은 쪽을 다시 부른다.
  async function loadShares() {
    const mySeq = seq
    sharesLoading.value = true
    sharesError.value = null
    let continueToTarget = false
    try {
      const data = await listShares({ page: paging.value.nextPage, size: SHARE_PAGE_SIZE })
      if (mySeq !== seq) return
      paging.value = appendSharePage(paging.value, data, SHARE_PAGE_SIZE)
      continueToTarget = needsMoreSharesFor(paging.value, wantedShareId.value, SHARE_PAGE_SIZE)
    } catch (e) {
      if (mySeq !== seq) return
      const err = toApiError(e)
      // 그 사이 팀을 나갔거나 팀이 없어졌다: 처음부터 다시 본다
      if (err.status === 404 && err.code === 'NOT_IN_TEAM') load()
      else sharesError.value = err
    } finally {
      if (mySeq === seq) sharesLoading.value = false
    }
    if (continueToTarget && mySeq === seq) loadShares()
  }

  // 이미 팀 화면에 있는 채로 다른 공유 줄을 가리키는 알림을 열면(화면이 새로 만들어지지 않는다) 그 줄까지 이어서 받는다.
  watch(wantedShareId, (id) => {
    if (
      team.value &&
      !sharesLoading.value &&
      !sharesError.value &&
      needsMoreSharesFor(paging.value, id, SHARE_PAGE_SIZE)
    ) {
      loadShares()
    }
  })

  // 만들기·합류 성공: 팀을 바로 보이고 공유 목록을 받는다. 값이 없으면 팀 상태가 바뀌었으니 다시 불러온다.
  function onJoined(joined?: Team | null) {
    if (!joined) {
      load()
      return
    }
    seq++
    // 팀을 불러오는 중에 합류하면 그 응답은 버려져 로딩을 끄지 못한다. 여기서 로딩과 앞선 오류를 정리한다.
    loading.value = false
    loadError.value = null
    team.value = joined
    paging.value = emptySharePaging()
    loadShares()
  }

  // 이 화면을 보는 채로 알림 창에서 초대를 수락했을 때
  watch(joinedTeam, (joined) => {
    if (joined) onJoined(joined)
  })

  function onLeft() {
    seq++
    team.value = null
    paging.value = emptySharePaging()
    // 나가기 확인은 화면 아래쪽에서 눌러 폼으로 바뀌면 위가 잘린다: 맨 위로 올린다.
    window.scrollTo({ top: 0 })
    showToast({ ...TEAM_LEFT_TOAST })
  }

  function onCountChanged(experienceId: number, count: number) {
    const share = shares.value.find((s) => s.experienceId === experienceId)
    if (share) share.feedbackCount = count
  }

  onMounted(load)

  return {
    loading,
    loadError,
    team,
    shares,
    shareTotal,
    hasMore,
    sharesLoading,
    sharesError,
    load,
    loadShares,
    onJoined,
    onLeft,
    onCountChanged,
  }
}
