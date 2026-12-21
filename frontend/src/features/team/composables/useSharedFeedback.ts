import { computed, ref, useId, watch } from 'vue'
import { toApiError } from '@/api/http'
import {
  FEEDBACK_MAX,
  canWriteFeedback,
  createFeedback,
  deleteFeedback,
  listFeedbacks,
  teamErrorMessage,
  validateFeedbackBody,
} from '@/api/teams'
import { refreshShownError } from '@/utils/fieldValidation'
import type { ApiError } from '@/types/api'
import type { Feedback, TeamShare } from '@/types/team'

/**
 * S-30 공유된 작업 한 줄의 펼침 상태: 피드백 목록 불러오기·쓰기·지우기.
 * 팀원에게는 한 일·날짜·종류·역량 태그만 보인다. 내 작업에는 피드백을 쓸 수 없다(서버 403 OWN_EXPERIENCE).
 * onCountChanged(experienceId, count): 피드백 수가 바뀌면 부모(목록)에 알린다.
 */
export function useSharedFeedback(
  share: () => TeamShare,
  onCountChanged: (experienceId: number, count: number) => void,
) {
  const panelId = useId()
  const open = ref(false)
  const loading = ref(false)
  const loadError = ref<ApiError | null>(null)
  const items = ref<Feedback[] | null>(null) // null = 아직 안 불러옴
  const loadedFor = ref<number | null>(null)

  const writable = computed(() => canWriteFeedback(share()))
  const count = computed(() => items.value?.length ?? share().feedbackCount)

  let seq = 0
  async function load() {
    const mySeq = ++seq
    loading.value = true
    loadError.value = null
    try {
      const data = await listFeedbacks(share().experienceId)
      if (mySeq !== seq) return
      items.value = data.items
    } catch (e) {
      if (mySeq !== seq) return
      loadError.value = toApiError(e)
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }

  function toggle() {
    open.value = !open.value
    if (open.value && loadedFor.value !== share().experienceId) {
      loadedFor.value = share().experienceId
      load()
    }
  }

  // 알림에서 이 줄로 들어올 때: 이미 불러온 피드백이 있어도(채택 전 상태일 수 있다) 펼치고 다시 받는다.
  function openAndRefresh() {
    open.value = true
    loadedFor.value = share().experienceId
    load()
  }

  // --- 피드백 쓰기 ---
  const draft = ref('')
  const draftError = ref('')
  const saving = ref(false)
  // 오류가 보이는 동안 글을 고치면 그 자리에서 다시 검사해 지운다(다시 제출하지 않아도)
  watch(draft, (value) => {
    draftError.value = refreshShownError(draftError.value, validateFeedbackBody(value))
  })

  // 글 칸은 "피드백 작성하기"를 눌러야 열린다(12/21 다 같이 수정). 등록에 성공하면 닫는다.
  const composing = ref(false)
  function openComposer() {
    composing.value = true
  }
  // 취소: 닫기만 하고 쓰던 글은 둔다(다시 열면 이어 쓴다). 보이던 오류는 지운다.
  function closeComposer() {
    if (saving.value) return
    composing.value = false
    draftError.value = ''
  }

  async function onSubmit() {
    if (saving.value) return
    draftError.value = validateFeedbackBody(draft.value)
    if (draftError.value) return
    saving.value = true
    try {
      const created = await createFeedback(share().experienceId, draft.value)
      items.value = [...(items.value ?? []), created]
      draft.value = ''
      composing.value = false
      onCountChanged(share().experienceId, items.value.length)
    } catch (e) {
      const err = toApiError(e)
      draftError.value = teamErrorMessage(err)
      // 공유가 꺼졌거나 팀을 나갔으면 목록을 다시 불러 사실대로 보인다
      if (err.status === 404) load()
    } finally {
      saving.value = false
    }
  }

  // 내 피드백을 고친 뒤(12/21 QA) 목록의 그 줄을 서버 응답으로 바꾼다
  function replaceItem(updated: Feedback) {
    items.value = (items.value ?? []).map((item) => (item.id === updated.id ? updated : item))
  }

  // --- 피드백 삭제 (쓴 사람만) ---
  const removeTarget = ref<Feedback | null>(null)
  const removeOpen = ref(false)
  const removing = ref(false)
  const removeError = ref('')

  function askRemove(item: Feedback) {
    removeTarget.value = item
    removeError.value = ''
    removeOpen.value = true
  }

  async function onRemove() {
    if (removing.value || !removeTarget.value) return
    const target = removeTarget.value
    removing.value = true
    removeError.value = ''
    try {
      await deleteFeedback(target.id)
      items.value = (items.value ?? []).filter((item) => item.id !== target.id)
      removeOpen.value = false
      onCountChanged(share().experienceId, items.value.length)
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 404) {
        // 이미 지워졌다. 목적은 이룬 셈이라 목록을 다시 받는다.
        removeOpen.value = false
        load()
      } else {
        removeError.value = teamErrorMessage(err)
      }
    } finally {
      removing.value = false
    }
  }

  return {
    panelId,
    open,
    loading,
    loadError,
    items,
    writable,
    count,
    load,
    toggle,
    openAndRefresh,
    draft,
    draftError,
    saving,
    composing,
    openComposer,
    closeComposer,
    onSubmit,
    replaceItem,
    removeOpen,
    removing,
    removeError,
    askRemove,
    onRemove,
    FEEDBACK_MAX,
  }
}
