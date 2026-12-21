import { onBeforeUnmount, ref } from 'vue'
import { toApiError } from '@/api/http'
import { reportComment } from '@/api/posts'
import type { PostComment, ReportReason } from '@/types/community'

/**
 * 댓글·답글 신고 상태(글 신고 usePostEngagement 와 같은 흐름). 신고한 댓글은 이번 화면에서 "신고됨"으로 바꿔 다시 누르지 않게 한다.
 * 서버가 "이미 신고한 댓글"(409)이라고 하면 결과가 같으므로 완료로 본다. 버튼은 회원·남의 댓글에만 보인다(화면이 정한다).
 */
export function useCommentReport() {
  const target = ref<PostComment | null>(null)
  const open = ref(false)
  const reporting = ref(false)
  const error = ref('')
  const reportedIds = ref(new Set<number>())

  let seq = 0
  onBeforeUnmount(() => {
    seq++
  })

  function openReport(comment: PostComment) {
    target.value = comment
    error.value = ''
    open.value = true
  }

  function markDone(id: number) {
    reportedIds.value = new Set([...reportedIds.value, id])
    open.value = false
  }

  async function submit(reason: ReportReason, memo: string) {
    const comment = target.value
    if (!comment || reporting.value) return
    const mySeq = seq
    reporting.value = true
    error.value = ''
    try {
      await reportComment(comment.id, reason, memo)
      if (mySeq === seq) markDone(comment.id)
    } catch (e) {
      if (mySeq !== seq) return
      const err = toApiError(e)
      if (err.code === 'ALREADY_REPORTED') markDone(comment.id)
      else error.value = err.message
    } finally {
      if (mySeq === seq) reporting.value = false
    }
  }

  const isReported = (id: number) => reportedIds.value.has(id)

  return { open, reporting, error, openReport, submit, isReported }
}
