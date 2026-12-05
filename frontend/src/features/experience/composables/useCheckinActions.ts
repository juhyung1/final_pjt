import { ref } from 'vue'
import { toApiError } from '@/api/http'
import { deleteCheckin } from '@/api/checkins'
import type { Checkin } from '@/types/experience'

/**
 * S-08 의 체크인 추가·수정·삭제 동작. 모달 열림과 선택한 체크인(수정·삭제 대상)을 들고 있고,
 * 저장·삭제가 끝나면 reload 로 기록을 다시 불러온다.
 */
export function useCheckinActions(reload: () => Promise<void>) {
  const modalOpen = ref(false)
  const selected = ref<Checkin | null>(null)
  const saved = ref(false)

  const deleteOpen = ref(false)
  const deleting = ref(false)
  const deleteError = ref('')

  /** 체크인 모달을 연다. checkin 을 주면 수정, 없으면 새로 작성. */
  function openModal(checkin: Checkin | null = null) {
    selected.value = checkin
    modalOpen.value = true
  }

  function onSaved() {
    saved.value = true
    reload()
  }

  function askDelete(checkin: Checkin) {
    selected.value = checkin
    deleteError.value = ''
    deleteOpen.value = true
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
    selected,
    saved,
    deleteOpen,
    deleting,
    deleteError,
    openModal,
    onSaved,
    askDelete,
    onDelete,
  }
}
