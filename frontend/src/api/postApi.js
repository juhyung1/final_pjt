import http from './http'

/** 게시글·댓글 — docs/api-contract.md 8장 */

/** category: 'FREE' | 'REVIEW' | undefined(전체), authorId: 특정 회원의 글만 */
export function getPosts({ category, authorId, page = 1, size = 20 } = {}, { signal } = {}) {
  return http.get('/posts', { params: { category: category || undefined, authorId: authorId || undefined, page, size }, signal }).then((r) => r.data)
}

export function getPost(id) {
  return http.get(`/posts/${id}`).then((r) => r.data)
}

/** { category, title, content, challengeId? } → PostDetail (challengeId가 있으면 서버가 REVIEW로 고정) */
export function createPost(form) {
  return http.post('/posts', form).then((r) => r.data)
}

/** { title?, content? } → PostDetail */
export function updatePost(id, form) {
  return http.patch(`/posts/${id}`, form).then((r) => r.data)
}

export function deletePost(id) {
  return http.delete(`/posts/${id}`)
}

export function getComments(postId, { page = 1, size = 50 } = {}) {
  return http.get(`/posts/${postId}/comments`, { params: { page, size } }).then((r) => r.data)
}

export function createComment(postId, content) {
  return http.post(`/posts/${postId}/comments`, { content }).then((r) => r.data)
}

export function updateComment(commentId, content) {
  return http.patch(`/comments/${commentId}`, { content }).then((r) => r.data)
}

export function deleteComment(commentId) {
  return http.delete(`/comments/${commentId}`)
}
