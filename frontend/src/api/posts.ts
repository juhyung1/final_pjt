// 게시판·댓글 API (F1314·F1315, W3-02). 경로·응답은 API 명세 v1.3 2.10절과 백엔드 PostDtos 를 따른다.
// 목록·상세·댓글 목록은 공개 API 라 비회원도 부른다(401 로 튕기지 않는다).
// 작성자 author 는 { id, nickname, mentor, withdrawn } 이고, 익명 글은 서버가 author 를 null 로 보낸다.
import http from './http'
import { cleanParams } from '../utils/cleanParams'
import { WITHDRAWN_MEMBER_LABEL } from '../utils/withdrawnLabel'
import type { PageResponse } from '@/types/api'
import type { Option } from '@/types/common'
import type {
  ActivityCounts,
  ActivityType,
  BoardType,
  CommentListParams,
  CommentPage,
  Post,
  PostAuthorInfo,
  PostComment,
  PostForm,
  PostFormErrors,
  PostFormField,
  PostItem,
  PostScrapResult,
  PostListParams,
  PostPayload,
  RawActivityCounts,
  RawAuthor,
  RawComment,
  RawPost,
  RawPostItem,
  ReportReason,
  LikeResult,
  RetroPart,
  RetroPartKey,
} from '@/types/community'
import type { Experiment } from '@/types/experiment'

// post.board_type 값 목록 (화면설계서 확인 필요 17번 답). 쿼리 board 도 이 값을 그대로 쓴다.
export const BOARD_TYPES: Option<BoardType>[] = [
  { value: 'REVIEW', label: '실험 후기' },
  { value: 'MENTOR_QA', label: '멘토 Q&A' },
  { value: 'FREE', label: '자유' },
  { value: 'TEAM_RECRUIT', label: '팀 모집' },
]
export const DEFAULT_BOARD: BoardType = 'REVIEW'

export const boardLabel = (value: string): string =>
  BOARD_TYPES.find((b) => b.value === value)?.label ?? ''
export const isBoardType = (value: string): value is BoardType =>
  BOARD_TYPES.some((b) => b.value === value)

// 입력 길이는 백엔드 PostDtos 와 같다.
export const TITLE_MAX = 100
export const BODY_MAX = 5000
export const COMMENT_MAX = 1000
export const KEYWORD_MAX = 50

/**
 * 작성자를 화면에서 쓰는 모양으로 바꾼다.
 * kind: 'ANONYMOUS'(익명) · 'WITHDRAWN'(탈퇴, 링크 없음) · 'USER'(프로필 링크 가능)
 */
export function normalizeAuthor(author: RawAuthor | null | undefined): PostAuthorInfo {
  if (!author) return { kind: 'ANONYMOUS', id: null, nickname: '익명', mentor: false }
  if (author.withdrawn || author.id == null) {
    return {
      kind: 'WITHDRAWN',
      id: null,
      nickname: WITHDRAWN_MEMBER_LABEL,
      mentor: false,
    }
  }
  return {
    kind: 'USER',
    id: author.id,
    nickname: author.nickname ?? '',
    mentor: author.mentor === true,
  }
}

function normalizePostItem(item: RawPostItem): PostItem {
  return {
    id: item.id,
    boardType: item.boardType ?? '',
    jobRoleId: item.jobRoleId ?? null,
    jobRoleName: item.jobRoleName ?? '',
    title: item.title ?? '',
    anonymous: item.anonymous === true,
    author: normalizeAuthor(item.author),
    commentCount: item.commentCount ?? 0,
    createdAt: item.createdAt ?? null,
    viewCount: item.viewCount ?? 0,
    likeCount: item.likeCount ?? 0,
    likedByMe: item.likedByMe === true,
    scrappedByMe: item.scrappedByMe === true,
    pinned: item.pinned === true,
  }
}

function normalizePost(item: RawPost): Post {
  return {
    ...normalizePostItem(item),
    experimentId: item.experimentId ?? null,
    body: item.body ?? '',
    mine: item.mine === true,
    updatedAt: item.updatedAt ?? null,
    scrapCount: item.scrapCount ?? 0,
  }
}

function normalizeComment(item: RawComment): PostComment {
  return {
    id: item.id,
    postId: item.postId ?? null,
    author: normalizeAuthor(item.author),
    body: item.body ?? '',
    mine: item.mine === true,
    anonymousPostAuthor: item.anonymousPostAuthor === true,
    createdAt: item.createdAt ?? null,
    updatedAt: item.updatedAt ?? null,
    parentId: item.parentId ?? null,
    deleted: item.deleted === true,
    replyTo: item.replyTo || null,
  }
}

export { NO_ROLE_LABEL, NO_ROLE_QUERY } from '@/utils/postRole'

/** GET /posts?boardType=&jobRoleId=&noJobRole=&keyword=&searchIn=&sort=&page=&size= — 고정 글 다음 sort 순(기본 최신순) 페이지 */
export async function listPosts(params: PostListParams): Promise<PageResponse<PostItem>> {
  const { data } = await http.get<PageResponse<RawPostItem>>('/posts', {
    params: cleanParams(params),
  })
  return { ...data, content: (data.content ?? []).map(normalizePostItem) }
}

/** GET /posts/popular — 커뮤니티 사이드바 인기글(12/21). 최근 7일 안에 쓴 글 중 좋아요 많은 순으로 3개까지(공개) */
export async function listPopularPosts(): Promise<PostItem[]> {
  const { data } = await http.get<RawPostItem[]>('/posts/popular')
  return (Array.isArray(data) ? data : []).map(normalizePostItem)
}

/** GET /users/me/post-activity — 내 활동 수(12/21, 회원) */
export async function getActivityCounts(): Promise<ActivityCounts> {
  const { data } = await http.get<RawActivityCounts>('/users/me/post-activity')
  return {
    WRITTEN: data?.written ?? 0,
    LIKED: data?.liked ?? 0,
    COMMENTED: data?.commented ?? 0,
    SCRAPPED: data?.scrapped ?? 0,
  }
}

/** GET /users/me/posts?type=&page=&size= — 내 활동 글 목록(12/21, 회원). 모든 게시판, 최신 글순 */
export async function listMyPosts(
  type: ActivityType,
  page: number,
  size: number,
): Promise<PageResponse<PostItem>> {
  const { data } = await http.get<PageResponse<RawPostItem>>('/users/me/posts', {
    params: { type, page, size },
  })
  return { ...data, content: (data.content ?? []).map(normalizePostItem) }
}

/** GET /posts/{id}. 남의 비공개 글·없는 글은 404 POST_NOT_FOUND */
export async function getPost(id: number | string): Promise<Post> {
  const { data } = await http.get<RawPost>(`/posts/${id}`)
  return normalizePost(data)
}

/**
 * 작성·수정 본문. 수정(PATCH)도 작성과 같은 칸을 모두 보낸다.
 * 후기가 아닌 게시판에서는 직무를 보내지 않는다(실험은 후기에서만 연결한다).
 * 상단 고정은 폼에 값이 있을 때만 보낸다. 값이 없는 옛 임시저장으로 고치면 서버가 고정 상태를 그대로 둔다.
 */
export function toPostPayload(form: PostForm): PostPayload {
  const review = form.boardType === 'REVIEW'
  return {
    boardType: form.boardType,
    jobRoleId: form.jobRoleId ? Number(form.jobRoleId) : null,
    experimentId: review && form.experimentId ? Number(form.experimentId) : null,
    title: form.title.trim(),
    body: form.body,
    anonymous: form.anonymous === true,
    ...(typeof form.pinned === 'boolean' ? { pinned: form.pinned } : {}),
  }
}

/** 서버로 보내기 전 확인. 서버와 같은 규칙이라 서버 오류 문구와 맞춘다. { 필드: 문구 } */
export function validatePost(form: PostForm): PostFormErrors {
  const errors: PostFormErrors = {}
  if (!isBoardType(form.boardType)) errors.boardType = '게시판을 골라 주세요.'
  const title = form.title.trim()
  if (!title) errors.title = '제목을 적어 주세요.'
  else if (title.length > TITLE_MAX) errors.title = `제목은 ${TITLE_MAX}자까지 쓸 수 있어요.`
  if (!form.body.trim()) errors.body = '본문을 적어 주세요.'
  else if (form.body.length > BODY_MAX) errors.body = `본문은 ${BODY_MAX}자까지 쓸 수 있어요.`
  return errors
}

/** POST /posts → 201 글 상세 */
export async function createPost(form: PostForm): Promise<Post> {
  const { data } = await http.post<RawPost>('/posts', toPostPayload(form))
  return normalizePost(data)
}

/** PATCH /posts/{id}. 남의 글 403 NOT_AUTHOR */
export async function updatePost(id: number | string, form: PostForm): Promise<Post> {
  const { data } = await http.patch<RawPost>(`/posts/${id}`, toPostPayload(form))
  return normalizePost(data)
}

/** DELETE /posts/{id} → 204. 댓글도 함께 지워진다. */
export async function deletePost(id: number | string): Promise<void> {
  await http.delete(`/posts/${id}`)
}

// --- 좋아요·스크랩·신고 (WT-07). 모두 회원 전용이라 비회원은 401 이다. ---
// 신고 사유 목록은 서버 PostDtos.REPORT_REASONS 와 같다.
export const REPORT_REASONS: Option<ReportReason>[] = [
  { value: 'SPAM', label: '광고·스팸' },
  { value: 'ABUSE', label: '욕설·비방' },
  { value: 'SEXUAL', label: '음란·선정적인 내용' },
  { value: 'PRIVACY', label: '개인정보 노출' },
  { value: 'OTHER', label: '기타' },
]
export const REPORT_MEMO_MAX = 500

/** POST /posts/{id}/like — 토글. 이미 눌렀으면 취소된다. */
export async function toggleLike(id: number | string): Promise<LikeResult> {
  const { data } = await http.post<LikeResult>(`/posts/${id}/like`)
  return { liked: data.liked === true, likeCount: data.likeCount ?? 0 }
}

/** POST /posts/{id}/scrap — 토글. 공고 스크랩과 별개다. */
export async function toggleScrap(id: number | string): Promise<PostScrapResult> {
  const { data } = await http.post<Partial<PostScrapResult>>(`/posts/${id}/scrap`)
  return { scrapped: data.scrapped === true, scrapCount: data.scrapCount ?? 0 }
}

/** POST /posts/{id}/report → 201. 중복 409 ALREADY_REPORTED, 내 글 403 CANNOT_REPORT_OWN_POST, 사유 틀림 400 */
export async function reportPost(
  id: number | string,
  reason: ReportReason,
  memo: string,
): Promise<void> {
  const trimmed = memo.trim()
  await http.post(`/posts/${id}/report`, { reason, memo: trimmed || null })
}

/** GET /posts/{id}/comments — 오래된 순 페이지 (size 최대 50) */
export async function listComments(
  postId: number | string,
  params: CommentListParams,
): Promise<CommentPage<PostComment>> {
  const { data } = await http.get<CommentPage<RawComment>>(`/posts/${postId}/comments`, {
    params: cleanParams(params),
  })
  return { ...data, content: (data.content ?? []).map(normalizeComment) }
}

/** POST /posts/{id}/comments. parentId 를 주면 답글(1단계, 답글에 단 답글은 서버가 원댓글로 바꾼다). 삭제된 원댓글이면 409 COMMENT_DELETED */
export async function createComment(
  postId: number | string,
  body: string,
  parentId: number | null = null,
): Promise<PostComment> {
  const { data } = await http.post<RawComment>(
    `/posts/${postId}/comments`,
    parentId == null ? { body } : { body, parentId },
  )
  return normalizeComment(data)
}

export async function updateComment(id: number, body: string): Promise<PostComment> {
  const { data } = await http.patch<RawComment>(`/comments/${id}`, { body })
  return normalizeComment(data)
}

/** DELETE /comments/{id} → 204. 답글이 달린 원댓글은 "삭제된 댓글"로 자리만 남는다. */
export async function deleteComment(id: number): Promise<void> {
  await http.delete(`/comments/${id}`)
}

/** POST /comments/{id}/report → 201. 글 신고와 같은 사유. 중복 409 ALREADY_REPORTED, 내 댓글 403 CANNOT_REPORT_OWN_COMMENT */
export async function reportComment(id: number, reason: ReportReason, memo: string): Promise<void> {
  const trimmed = memo.trim()
  await http.post(`/comments/${id}/report`, { reason, memo: trimmed || null })
}

/** 서버 오류 코드 → 입력칸. S-25 는 400 을 해당 입력 아래에 보여 준다. */
export const POST_ERROR_FIELDS: Record<string, PostFormField> = {
  INVALID_BOARD_TYPE: 'boardType',
  JOB_ROLE_REQUIRED: 'jobRoleId',
  JOB_ROLE_NOT_FOUND: 'jobRoleId',
  EXPERIMENT_NOT_FOUND: 'experimentId',
  EXPERIMENT_NOT_COMPLETED: 'experimentId',
}

/** "2026-12-02T21:00:00" → "2026.12.02 21:00" */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return ''
  const [date, time = ''] = String(value).split('T')
  return `${date.replaceAll('-', '.')} ${time.slice(0, 5)}`.trim()
}

// --- 회고에서 불러오기 (S-25, JL14) ---
// 회고 중 공개할 칸만 골라 본문에 옮긴다. 결과물 링크는 옮기지 않는다(화면설계서 S-25: 개인 메모·링크는 자동 복사하지 않음).
// 어떤 칸을 기본으로 고를지는 유예린과 확인 필요. 지금은 실험 내용·실제로 한 일만 기본 선택이다.
export const RETRO_PARTS: RetroPart[] = [
  { key: 'task', label: '실험 내용', defaultOn: true },
  { key: 'actual', label: '실제로 한 일', defaultOn: true },
  { key: 'difficulty', label: '어려웠던 점', defaultOn: false },
  { key: 'retryIntent', label: '다시 해 볼 마음', defaultOn: false },
]

/** 실험에서 옮길 수 있는 칸만 { key: 글 } 으로. 값이 없는 칸은 빠진다. */
export function retroParts(
  experiment: Experiment | null | undefined,
): Partial<Record<RetroPartKey, string>> {
  const r = experiment?.retrospective
  const values: Record<RetroPartKey, string> = {
    task: experiment?.task?.trim() ?? '',
    actual: r?.actual?.trim() ?? '',
    difficulty: r?.difficulty?.trim() ?? '',
    retryIntent: r?.retryIntent ? `${r.retryIntent} / 5` : '',
  }
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v))
}

/** 고른 칸을 "[이름]\n내용" 묶음으로 이어 붙인다. picks: Set 또는 배열 */
export function buildRetroText(
  experiment: Experiment | null | undefined,
  picks: Iterable<RetroPartKey>,
): string {
  const parts = retroParts(experiment)
  const chosen = new Set(picks)
  return RETRO_PARTS.filter((p) => chosen.has(p.key) && parts[p.key])
    .map((p) => `[${p.label}]\n${parts[p.key]}`)
    .join('\n\n')
}

/** 지금 본문 뒤에 붙인다. 본문이 비어 있지 않으면 빈 줄 하나를 사이에 둔다. */
export function appendToBody(body: string, text: string): string {
  if (!text) return body
  return body.trim() ? `${body.replace(/\s+$/, '')}\n\n${text}` : text
}

/** 제목이 비어 있을 때만 쓰는 추천 제목 (100자 이하) */
export function suggestTitle(experiment: Experiment | null | undefined): string {
  const task = experiment?.task?.trim() ?? ''
  if (!task) return ''
  const prefix = experiment?.jobRoleName ? `${experiment.jobRoleName} 실험 후기: ` : '실험 후기: '
  return `${prefix}${task}`.slice(0, TITLE_MAX)
}

/** 만든 시각과 고친 시각이 다르면 "(수정됨)" 을 보인다. */
export function isEdited(item: { createdAt: string | null; updatedAt: string | null }): boolean {
  return Boolean(item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt)
}
