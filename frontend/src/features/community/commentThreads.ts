import type { CommentThread, PostComment } from '@/types/community'

// 댓글·답글 묶음 규칙(반응형 없음). 서버는 원댓글 순서대로, 각 원댓글 바로 뒤에 그 답글을 보낸다(PostMapper.findComments).
// 그래서 받은 순서대로 원댓글 아래에 답글을 붙이면 된다. 답글은 1단계라 parentId 는 언제나 원댓글 id 다.

/** 답글이면 원댓글 id, 원댓글이면 자기 id. */
export const rootIdOf = (comment: PostComment): number => comment.parentId ?? comment.id

/** 받은 순서 그대로 원댓글 묶음을 만든다. 원댓글을 아직 받지 못한 답글은 따로 한 묶음으로 둔다(보통 없음). */
export function groupThreads(comments: PostComment[]): CommentThread[] {
  const threads: CommentThread[] = []
  const byRoot = new Map<number, CommentThread>()
  for (const comment of comments) {
    if (comment.parentId == null) {
      const thread = { root: comment, replies: [] }
      threads.push(thread)
      byRoot.set(comment.id, thread)
      continue
    }
    const thread = byRoot.get(comment.parentId)
    if (thread) thread.replies.push(comment)
    else threads.push({ root: comment, replies: [] })
  }
  return threads
}

/** 새 답글을 그 원댓글 묶음의 맨 끝에 넣는다. 묶음이 목록에 없으면 맨 뒤에 붙인다. */
export function insertReply(comments: PostComment[], reply: PostComment): PostComment[] {
  const root = reply.parentId ?? reply.id
  let at = -1
  comments.forEach((c, i) => {
    if (rootIdOf(c) === root) at = i
  })
  if (at < 0) return [...comments, reply]
  return [...comments.slice(0, at + 1), reply, ...comments.slice(at + 1)]
}

/**
 * 새 답글이 아직 안 받은 서버 행보다 뒤에 있는가. 더 받을 쪽이 있을 때, 그 묶음이 받은 목록의 마지막이거나(답글이 뒤에 더 있을 수 있다)
 * 목록에 없으면 그렇다. 이런 답글은 "받은 개수"(다음 쪽 계산)에 넣으면 안 된다.
 */
export function isBeyondLoaded(
  loaded: PostComment[],
  reply: PostComment,
  hasMore: boolean,
): boolean {
  if (!hasMore) return false
  const root = rootIdOf(reply)
  const last = loaded[loaded.length - 1]
  return !last || rootIdOf(last) === root || !loaded.some((c) => rootIdOf(c) === root)
}

type CommentPage = { content: PostComment[]; totalElements?: number }

/**
 * 받은 행(loaded) 다음 쪽을 받아 이어 붙일 행을 돌려준다. 그 사이 남이 앞쪽에 답글을 달거나 댓글을 지우면 서버의 쪽 위치가 밀려
 * 댓글을 건너뛰거나 같은 쪽만 되풀이해 받는다. 총 개수가 알던 값(knownTotal)과 다르거나, 겹치는 행이 다르거나, 새로 받은 행이 없는데 더 있다고 하면 밀린 것으로 보고 앞쪽도 다시 받는다.
 */
export async function loadNextRows(
  loaded: PostComment[],
  size: number,
  knownTotal: number,
  fetchPage: (page: number) => Promise<CommentPage>,
): Promise<{ rows: PostComment[]; total: number | undefined }> {
  const page = Math.floor(loaded.length / size)
  const next = await fetchPage(page)
  const overlap = loaded.slice(page * size)
  const seen = new Set(loaded.map((c) => c.id))
  const fresh = next.content.slice(overlap.length)
  const shifted =
    (next.totalElements ?? knownTotal) !== knownTotal ||
    overlap.some((c, i) => c.id !== next.content[i]?.id) ||
    fresh.some((c) => seen.has(c.id)) ||
    (fresh.length === 0 && loaded.length < (next.totalElements ?? 0))
  if (page === 0) return { rows: next.content, total: next.totalElements }
  if (!shifted) return { rows: [...loaded, ...fresh], total: next.totalElements }
  const front = await Promise.all(Array.from({ length: page }, (_, i) => fetchPage(i)))
  const rows = new Map([...front, next].flatMap((p) => p.content).map((c) => [c.id, c]))
  return { rows: [...rows.values()], total: next.totalElements }
}

/** 받은 행에 ahead(받은 범위보다 뒤에 있는 새 답글)를 다시 얹는다. 서버가 이미 보내 준 것은 그 자리를 쓰고, 아직 안 왔으면 묶음 끝에 둔다. */
export function placeAhead(
  rows: PostComment[],
  ahead: PostComment[],
): { comments: PostComment[]; ahead: PostComment[] } {
  const got = new Set(rows.map((c) => c.id))
  const left = ahead.filter((c) => !got.has(c.id))
  return { comments: left.reduce(insertReply, rows), ahead: left }
}

/** 삭제된 원댓글 자리(서버 응답과 같은 모양: 본문 없음, 내 것 아님). */
export function asDeleted(comment: PostComment): PostComment {
  return { ...comment, body: '', mine: false, deleted: true }
}

export interface DeleteOutcome {
  comments: PostComment[]
  /** 목록에서 빠진 행 수(삭제된 원댓글 자리도 한 행이다). 총 개수에서 뺀다 */
  removedRows: number
  /** 아직 안 받은 쪽에 답글이 있을 수 있어 화면만으로 결과를 알 수 없다. 처음부터 다시 받는다 */
  needsReload: boolean
}

/**
 * 댓글을 지운 뒤 화면 목록을 서버 규칙(PostService.deleteComment)과 같게 맞춘다.
 * - 답글이 있는 원댓글: 삭제된 댓글 자리로 바꾼다.
 * - 답글이 없는 원댓글: 뺀다. 단 목록의 마지막 묶음이고 더 받을 쪽이 있으면 답글이 뒤에 있을 수 있어 다시 받는다.
 * - 답글: 뺀다. 그 원댓글이 삭제된 자리이고 남은 답글이 없으면 그 자리도 뺀다(같은 이유로 마지막 묶음이면 다시 받는다).
 */
export function applyDelete(
  comments: PostComment[],
  target: PostComment,
  hasMore: boolean,
): DeleteOutcome {
  const root = rootIdOf(target)
  const isLastThread = comments.length > 0 && rootIdOf(comments[comments.length - 1]!) === root
  const unsure = hasMore && isLastThread
  if (target.parentId == null) {
    const hasReplies = comments.some((c) => c.parentId === target.id)
    if (hasReplies) {
      return {
        comments: comments.map((c) => (c.id === target.id ? asDeleted(c) : c)),
        removedRows: 0,
        needsReload: false,
      }
    }
    return {
      comments: comments.filter((c) => c.id !== target.id),
      removedRows: 1,
      needsReload: unsure,
    }
  }
  const rest = comments.filter((c) => c.id !== target.id)
  const rootRow = rest.find((c) => c.id === root)
  const repliesLeft = rest.some((c) => c.parentId === root)
  if (rootRow?.deleted && !repliesLeft) {
    return {
      comments: rest.filter((c) => c.id !== root),
      removedRows: 2,
      needsReload: unsure,
    }
  }
  return { comments: rest, removedRows: 1, needsReload: false }
}

/** 화면에 보이는 댓글 수: 서버 총 행 수에서 지금 받은 "삭제된 댓글" 자리를 뺀다(글 목록의 댓글 수와 같은 기준). */
export function visibleCount(total: number, comments: PostComment[]): number {
  return Math.max(0, total - comments.filter((c) => c.deleted).length)
}
