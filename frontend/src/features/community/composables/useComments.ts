import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { toApiError } from '@/api/http'
import { createComment, deleteComment, listComments, updateComment } from '@/api/posts'
import { useHighlightNew } from '@/composables/useHighlightNew'
import type { ApiError } from '@/types/api'
import type { PostComment } from '@/types/community'
import {
  applyDelete,
  groupThreads,
  insertReply,
  isBeyondLoaded,
  loadThroughNextPage,
  placeAhead,
} from '../commentThreads'

const COMMENT_PAGE = 50

/**
 * S-24 댓글 목록과 쓰기·고치기·지우기 상태. 글이 바뀌면 이 상태를 쓰는 컴포넌트가 다시 만들어지므로
 * (PostDetailView 가 글을 새로 불러오는 동안 댓글 영역을 치운다) 화면을 떠난 뒤 도착한 응답은 seq 로 버린다.
 */
export function useComments(postId: () => string) {
  const highlight = useHighlightNew()
  const comments = ref<PostComment[]>([])
  const commentTotal = ref(0)
  // 화면에 보이는 댓글 수(삭제된 댓글 자리는 뺀다. 아직 안 받은 쪽의 자리도 서버가 빼서 준다).
  const shownTotal = ref(0)
  const commentsLoading = ref(false)
  const commentsError = ref<ApiError | null>(null)
  const hasMoreComments = computed(() => comments.value.length < commentTotal.value)
  // 원댓글 아래 답글 묶음(commentThreads.ts). 총 개수(commentTotal)는 "삭제된 댓글" 자리까지 센 서버 행 수다.
  const threads = computed(() => groupThreads(comments.value))

  // 화면을 떠난 뒤 도착한 응답이 상태를 바꾸지 않게 한다.
  let seq = 0
  onBeforeUnmount(() => {
    seq++
  })

  // 다음 쪽 번호는 "지금까지 받은 개수"로 정한다. 댓글을 지우거나 쓰면 서버 쪽 위치(offset)가 밀리므로,
  // 쪽 번호를 따로 들고 있으면 한 개를 건너뛰거나 빈 쪽만 계속 부른다. 겹쳐 받은 댓글은 id 로 한 번만 남긴다.
  // 댓글을 쓰거나 고치거나 지우면 commentsVer 를 올린다. 그 사이 받던 댓글 목록 응답은 요청 전 서버 목록을
  // 바탕으로 만든 것이라 방금 바꾼 내용을 되돌리므로 버린다("더 보기"를 다시 누르면 지금 목록 기준으로 받는다).
  // 버린 것이 첫 목록(reset)이면 기존 댓글을 아예 못 보게 되므로 지금 상태로 첫 목록을 다시 받는다.
  let commentsVer = 0
  // 목록 응답을 화면에 반영한 횟수. 댓글 등록 중에 목록이 반영됐으면 그 목록에 새 댓글이 이미 들어 있을 수 있다.
  let readsDone = 0
  // 받은 범위보다 뒤에 있는 내 새 답글의 id. 다음 쪽을 정하는 "받은 개수"에서 빼야 사이의 댓글을 건너뛰지 않는다.
  let aheadIds = new Set<number>()
  const loadedRows = () => comments.value.filter((c) => !aheadIds.has(c.id))
  async function loadComments(reset = false) {
    const mySeq = seq
    const myVer = reset ? ++commentsVer : commentsVer
    const loadedCount = reset ? 0 : loadedRows().length
    let reloadFirst = false
    commentsLoading.value = true
    commentsError.value = null
    try {
      const { rows, total, visible } = await loadThroughNextPage(
        loadedCount,
        COMMENT_PAGE,
        (page) => listComments(postId(), { page, size: COMMENT_PAGE }),
      )
      if (mySeq !== seq) return
      if (myVer !== commentsVer) {
        reloadFirst = reset
        return
      }
      const ahead = reset ? [] : comments.value.filter((c) => aheadIds.has(c.id))
      const merged = placeAhead(rows, ahead)
      comments.value = merged.comments
      aheadIds = new Set(merged.ahead.map((c) => c.id))
      commentTotal.value = total ?? comments.value.length
      shownTotal.value = visible ?? comments.value.filter((c) => !c.deleted).length
      readsDone++
    } catch (e) {
      if (mySeq !== seq) return
      if (myVer !== commentsVer) {
        reloadFirst = reset
        return
      }
      commentsError.value = toApiError(e)
    } finally {
      if (mySeq === seq) {
        commentsLoading.value = false
        if (reloadFirst) loadComments(true)
      }
    }
  }
  onMounted(() => loadComments(true))

  // --- 댓글 쓰기 ---
  const newComment = ref('')
  const commentSaving = ref(false)
  const commentError = ref('')

  async function onAddComment() {
    if (commentSaving.value) return // 저장 중 Enter·단축키 연타로 같은 글이 여러 번 등록되지 않게
    const body = newComment.value
    if (!body.trim()) {
      commentError.value = '댓글을 적어 주세요.'
      return
    }
    const mySeq = seq
    const myReads = readsDone
    commentSaving.value = true
    commentError.value = ''
    try {
      const created = await createComment(postId(), body)
      if (mySeq !== seq) return
      highlight.mark(created.id)
      commentsVer++
      if (readsDone !== myReads) {
        // 기다리는 동안 목록이 반영됐으면 새 댓글이 이미 목록·총 개수에 들어 있는지 알 수 없다. 서버 기준으로 다시 받는다.
        loadComments(true)
      } else if (!comments.value.some((c) => c.id === created.id)) {
        // 오래된 순 목록이라 끝까지 불러왔을 때만 바로 붙인다. 아니면 개수만 늘리고 "더 보기"로 본다.
        if (!hasMoreComments.value) comments.value = [...comments.value, created]
        commentTotal.value += 1
        shownTotal.value += 1
      }
      // 등록을 기다리는 동안 더 쓴 내용은 지우지 않는다. 보낸 글과 같을 때만 비운다.
      if (newComment.value === body) newComment.value = ''
    } catch (e) {
      if (mySeq !== seq) return
      const err = toApiError(e)
      commentError.value = err.fieldErrors[0]?.reason ?? err.message
    } finally {
      commentSaving.value = false
    }
  }

  // --- 댓글 수정·삭제 (본인 댓글만, mine) ---
  const editingId = ref<number | null>(null)
  const editBody = ref('')
  const editSaving = ref(false)
  const editError = ref('')

  function startEdit(comment: PostComment) {
    editingId.value = comment.id
    editBody.value = comment.body
    editError.value = ''
  }

  async function saveEdit(comment: PostComment) {
    if (editSaving.value) return
    if (!editBody.value.trim()) {
      editError.value = '댓글을 적어 주세요.'
      return
    }
    const mySeq = seq
    const body = editBody.value
    editSaving.value = true
    editError.value = ''
    try {
      const updated = await updateComment(comment.id, body)
      if (mySeq !== seq) return
      commentsVer++
      comments.value = comments.value.map((c) => (c.id === updated.id ? updated : c))
      // 저장을 기다리는 동안 다른 댓글 수정 칸을 열었거나 같은 칸에 더 썼으면 칸을 닫지 않는다(쓰던 내용을 지우지 않게).
      if (editingId.value === comment.id && editBody.value === body) editingId.value = null
    } catch (e) {
      if (mySeq !== seq || editingId.value !== comment.id) return
      const err = toApiError(e)
      editError.value = err.fieldErrors[0]?.reason ?? err.message
    } finally {
      editSaving.value = false
    }
  }

  const removeTarget = ref<PostComment | null>(null)
  const removeOpen = ref(false)
  const removing = ref(false)
  const removeError = ref('')
  function askRemove(comment: PostComment) {
    removeTarget.value = comment
    removeError.value = ''
    removeOpen.value = true
  }
  async function onRemoveComment() {
    const mySeq = seq
    const target = removeTarget.value
    if (!target) return
    removing.value = true
    removeError.value = ''
    try {
      await deleteComment(target.id)
      if (mySeq !== seq) return
      commentsVer++
      removeOpen.value = false
      // 답글이 있는 원댓글은 "삭제된 댓글" 자리로 남고, 마지막 답글이 지워지면 그 자리도 빠진다(서버 규칙과 같다).
      const outcome = applyDelete(comments.value, target, hasMoreComments.value)
      if (outcome.needsReload) {
        loadComments(true)
        return
      }
      comments.value = outcome.comments
      commentTotal.value = Math.max(0, commentTotal.value - outcome.removedRows)
      shownTotal.value = Math.max(0, shownTotal.value - 1)
    } catch (e) {
      if (mySeq !== seq) return
      const err = toApiError(e)
      // 이미 지워졌으면 목록에서 빼고 닫은 뒤, 개수는 서버 기준으로 다시 받는다.
      if (err.status === 404) {
        commentsVer++
        comments.value = comments.value.filter((c) => c.id !== target.id)
        removeOpen.value = false
        loadComments(true)
      } else {
        removeError.value = err.message
      }
    } finally {
      removing.value = false
    }
  }

  // --- 답글 (1단계. 답글에 단 답글은 서버가 원댓글로 바꿔 저장한다) ---
  const replyTo = ref<PostComment | null>(null)
  const replyBody = ref('')
  const replySaving = ref(false)
  const replyError = ref('')

  function startReply(comment: PostComment) {
    if (replyTo.value?.id !== comment.id) replyBody.value = ''
    replyTo.value = comment
    replyError.value = ''
  }

  function cancelReply() {
    replyTo.value = null
    replyError.value = ''
  }

  async function onAddReply() {
    const parent = replyTo.value
    if (!parent || replySaving.value) return
    const body = replyBody.value
    if (!body.trim()) {
      replyError.value = '답글을 적어 주세요.'
      return
    }
    const mySeq = seq
    const myReads = readsDone
    replySaving.value = true
    replyError.value = ''
    try {
      const created = await createComment(postId(), body, parent.id)
      if (mySeq !== seq) return
      highlight.mark(created.id)
      commentsVer++
      if (!comments.value.some((c) => c.id === created.id)) {
        if (readsDone !== myReads) {
          // 기다리는 동안 목록이 반영됐으면 총 개수에 새 답글이 이미 들어 있는지 알 수 없다(새 댓글과 같다).
          loadComments(true)
        } else {
          if (isBeyondLoaded(loadedRows(), created, hasMoreComments.value)) aheadIds.add(created.id)
          comments.value = insertReply(comments.value, created)
          commentTotal.value += 1
          shownTotal.value += 1
        }
      }
      // 등록을 기다리는 동안 더 쓴 내용이 있거나 다른 댓글로 옮겼으면 칸을 닫지도 비우지도 않는다(수정 칸과 같다).
      if (replyTo.value?.id === parent.id && replyBody.value === body) {
        replyBody.value = ''
        replyTo.value = null
      }
    } catch (e) {
      if (mySeq !== seq) return
      const err = toApiError(e)
      replyError.value = err.fieldErrors[0]?.reason ?? err.message
    } finally {
      replySaving.value = false
    }
  }

  return {
    isNewComment: highlight.isNew,
    comments,
    threads,
    shownTotal,
    replyTo,
    replyBody,
    replySaving,
    replyError,
    startReply,
    cancelReply,
    onAddReply,
    commentTotal,
    commentsLoading,
    commentsError,
    hasMoreComments,
    loadComments,
    newComment,
    commentSaving,
    commentError,
    onAddComment,
    editingId,
    editBody,
    editSaving,
    editError,
    startEdit,
    saveEdit,
    removeOpen,
    removing,
    removeError,
    askRemove,
    onRemoveComment,
  }
}
