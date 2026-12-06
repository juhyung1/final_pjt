import { computed, onMounted, ref } from 'vue'
import { toApiError } from '@/api/http'
import {
  adoptFeedback,
  adoptedFeedbacks,
  deleteFeedback,
  getMyTeam,
  listFeedbacks,
  shareExperience,
  teamErrorMessage,
  unadoptFeedback,
  unshareExperience,
} from '@/api/teams'
import type { ApiError } from '@/types/api'
import type { Feedback, Team } from '@/types/team'

/**
 * S-08 경험 기록 상세의 "팀 공유·피드백" 카드 상태 (JL11). 이 기록의 주인만 보는 화면이다.
 * 팀 공유 켜기·끄기, 받은 피드백(채택·채택 취소), "채택한 피드백"을 다룬다.
 * 채택한 피드백은 이 화면에 표시만 된다. 분석 점수·근거·AI 브리핑에는 반영되지 않는다.
 */
export function useExperienceTeam(experienceId: () => number | string) {
  const loading = ref(true)
  const loadError = ref<ApiError | null>(null)
  const team = ref<Team | null>(null) // null = 팀 없음
  const shared = ref(false)
  const items = ref<Feedback[]>([])

  const adopted = computed(() => adoptedFeedbacks(items.value))

  let seq = 0
  async function load() {
    const mySeq = ++seq
    loading.value = true
    loadError.value = null
    try {
      const [mine, feedback] = await Promise.all([getMyTeam(), listFeedbacks(experienceId())])
      if (mySeq !== seq) return
      team.value = mine
      shared.value = feedback.shared
      items.value = feedback.items
    } catch (e) {
      if (mySeq !== seq) return
      loadError.value = toApiError(e)
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }
  onMounted(load)

  // --- 공유 켜기·끄기 ---
  const toggling = ref(false)
  const actionError = ref('')

  async function onToggleShare() {
    if (toggling.value) return
    toggling.value = true
    actionError.value = ''
    try {
      if (shared.value) await unshareExperience(experienceId())
      else await shareExperience(experienceId())
      await load()
    } catch (e) {
      const err = toApiError(e)
      actionError.value = teamErrorMessage(err)
      // 이미 공유 중이거나 팀 상태가 바뀐 경우: 서버 기준으로 다시 보인다
      if (['ALREADY_SHARED', 'NOT_IN_TEAM'].includes(err.code)) await load()
    } finally {
      toggling.value = false
    }
  }

  // --- 채택·채택 취소 (기록 주인만) ---
  const busyId = ref<number | null>(null)

  function replaceItem(updated: Feedback) {
    items.value = items.value.map((item) => (item.id === updated.id ? updated : item))
  }

  async function onAdopt(item: Feedback) {
    if (busyId.value != null) return
    busyId.value = item.id
    actionError.value = ''
    try {
      replaceItem(await adoptFeedback(item.id))
    } catch (e) {
      const err = toApiError(e)
      actionError.value = teamErrorMessage(err)
      if (err.status === 404) await load() // 작성자가 그 사이 지웠다
    } finally {
      busyId.value = null
    }
  }

  async function onUnadopt(item: Feedback) {
    if (busyId.value != null) return
    busyId.value = item.id
    actionError.value = ''
    try {
      await unadoptFeedback(item.id)
      replaceItem({ ...item, adopted: false })
    } catch (e) {
      const err = toApiError(e)
      actionError.value = teamErrorMessage(err)
      if (err.status === 404) await load()
    } finally {
      busyId.value = null
    }
  }

  // 주인은 남의 피드백을 지울 수 없으므로 FeedbackList 의 삭제 버튼은 보이지 않는다(mine 일 때만). 아래는 만약을 위한 처리다.
  async function onDelete(item: Feedback) {
    busyId.value = item.id
    try {
      await deleteFeedback(item.id)
      items.value = items.value.filter((x) => x.id !== item.id)
    } catch (e) {
      actionError.value = teamErrorMessage(toApiError(e))
    } finally {
      busyId.value = null
    }
  }

  return {
    loading,
    loadError,
    team,
    shared,
    items,
    adopted,
    load,
    toggling,
    actionError,
    onToggleShare,
    busyId,
    onAdopt,
    onUnadopt,
    onDelete,
  }
}
