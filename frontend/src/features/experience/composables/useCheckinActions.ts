import { computed, ref } from 'vue'
import { toApiError } from '@/api/http'
import { deleteCheckin, getCheckinDeletionImpact } from '@/api/checkins'
import { useHighlightNew } from '@/composables/useHighlightNew'
import type { Checkin } from '@/types/experience'
import { useDeletionImpactNotice } from './useDeletionImpactNotice'

/**
 * S-08 의 체크아웃 추가·수정·삭제 동작. 모달 열림과 선택한 체크아웃(수정·삭제 대상)을 들고 있고,
 * 저장·삭제가 끝나면 reload 로 기록을 다시 불러온다.
 */
export function useCheckinActions(reload: () => Promise<void>) {
  const modalOpen = ref(false)
  /** 체크아웃 모달이 저장 중인지. 모달이 알려 준다 */
  const modalSaving = ref(false)
  const selected = ref<Checkin | null>(null)
  const saved = ref(false)
  const highlight = useHighlightNew()

  const deleteOpen = ref(false)
  const deleting = ref(false)
  const deleteError = ref('')
  const impact = useDeletionImpactNotice()
  const deleteMessage = computed(() => impact.withNotice('삭제하면 관련 분석을 다시 해야 해요.'))

  /** 체크아웃 모달을 연다. checkin 을 주면 수정, 없으면 새로 작성. */
  function openModal(checkin: Checkin | null = null) {
    selected.value = checkin
    modalOpen.value = true
  }

  /** 새로 만든 체크아웃이면 id 를 받아 그 줄을 1초 동안 강조한다(수정은 id 없음) */
  function onSaved(createdId?: number) {
    saved.value = true
    highlight.mark(createdId)
    reload()
  }

  function askDelete(checkin: Checkin) {
    selected.value = checkin
    deleteError.value = ''
    deleteOpen.value = true
    void impact.load(() => getCheckinDeletionImpact(checkin.id), '체크아웃')
  }

  async function onDelete() {
    if (deleting.value || !selected.value) return
    deleting.value = true
    try {
      await deleteCheckin(selected.value.id)
      deleteOpen.value = false
      await reload()
    } catch (e) {
      deleteError.value = toApiError(e).message
    } finally {
      deleting.value = false
    }
  }

  return {
    modalOpen,
    modalSaving,
    selected,
    saved,
    deleteOpen,
    deleting,
    deleteError,
    deleteMessage,
    openModal,
    onSaved,
    isNewCheckin: highlight.isNew,
    askDelete,
    onDelete,
  }
}
