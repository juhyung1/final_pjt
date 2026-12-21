import { ref, watch } from 'vue'
import { toApiError } from '@/api/http'
import { teamErrorMessage, updateFeedback, validateFeedbackBody } from '@/api/teams'
import { refreshShownError } from '@/utils/fieldValidation'
import type { Feedback } from '@/types/team'

/**
 * S-30 공유된 작업 한 줄에서 내 피드백 고치기 (12/21 QA). 한 번에 한 건만 고친다.
 * 성공하면 onSaved(서버 응답)로 목록의 그 줄을 바꾸게 한다("(수정됨)" 표시가 붙는다).
 * 그 사이 지워졌거나 공유가 꺼졌으면(404), 채택됐으면(409 FEEDBACK_ADOPTED) 문구를 보이고 onStale 로 목록을 다시 받게 한다.
 * 저장하는 동안에는 다른 줄을 열거나 닫지 않는다. 열어 두면 저장이 끝날 때 그 줄의 편집기가 닫혀 고치던 글이 사라진다(PR #701 Codex P2).
 */
export function useFeedbackEdit(onSaved: (item: Feedback) => void, onStale: () => void) {
  const editingId = ref<number | null>(null)
  const editDraft = ref('')
  const editError = ref('')
  const editSaving = ref(false)
  // 오류가 보이는 동안 글을 고치면 그 자리에서 다시 검사해 지운다(쓰기 칸과 같다)
  watch(editDraft, (value) => {
    editError.value = refreshShownError(editError.value, validateFeedbackBody(value))
  })

  function startEdit(item: Feedback) {
    if (editSaving.value) return
    editingId.value = item.id
    editDraft.value = item.body
    editError.value = ''
  }

  function cancelEdit() {
    if (editSaving.value) return // 취소 버튼은 잠겨 있지만 Esc 는 들어온다
    editingId.value = null
    editError.value = ''
  }

  async function saveEdit() {
    const id = editingId.value
    if (editSaving.value || id === null) return
    editError.value = validateFeedbackBody(editDraft.value)
    if (editError.value) return
    editSaving.value = true
    try {
      onSaved(await updateFeedback(id, editDraft.value))
      editingId.value = null
    } catch (e) {
      const err = toApiError(e)
      editError.value = teamErrorMessage(err)
      if (err.status === 404 || err.status === 409) onStale()
    } finally {
      editSaving.value = false
    }
  }

  return { editingId, editDraft, editError, editSaving, startEdit, cancelEdit, saveEdit }
}
