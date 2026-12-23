// 게시판·댓글(F1314·F1315, W3-02) 타입. 근거: PostDtos.java(PostRequest·CommentRequest·Author·PostItem·PostDetail·CommentResponse), API 명세 v1.3 2.10절.
import type { PageResponse } from './api'

/** 게시판 종류. 서버 post.board_type 의 값 목록이다(PostDtos.BOARD_TYPES). */
export type BoardType = 'REVIEW' | 'MENTOR_QA' | 'FREE' | 'TEAM_RECRUIT'

/** 서버 PostDtos.Author. 익명 글이면 author 자체가 null 이라 이 모양으로 오지 않는다. 탈퇴한 회원은 id 가 null, withdrawn 이 true. */
export interface RawAuthor {
  id?: number | null
  nickname?: string | null
  mentor?: boolean
  withdrawn?: boolean
}

/** 작성자 표시 종류. ANONYMOUS(익명) · WITHDRAWN(탈퇴, 링크 없음) · USER(프로필 링크 가능). */
export type AuthorKind = 'ANONYMOUS' | 'WITHDRAWN' | 'USER'

/** 화면에서 쓰는 작성자. */
export interface PostAuthorInfo {
  kind: AuthorKind
  id: number | null
  nickname: string
  mentor: boolean
}

/** 서버 PostDtos.PostItem(목록 한 줄). */
export interface RawPostItem {
  id: number
  boardType?: string | null
  jobRoleId?: number | null
  jobRoleName?: string | null
  title?: string | null
  anonymous?: boolean
  author?: RawAuthor | null
  commentCount?: number | null
  createdAt?: string | null
  // WT-07 참여 필드. 옛 서버 응답에는 없을 수 있어 선택으로 두고 normalize 에서 0·false 로 채운다.
  viewCount?: number | null
  likeCount?: number | null
  likedByMe?: boolean
  scrappedByMe?: boolean
  /** 운영자가 상단에 고정한 글(12/21). 옛 응답에는 없다. */
  pinned?: boolean
}

/** 서버 PostDtos.PostDetail(글 상세). 목록 한 줄에 본문·실험·내 글 여부·수정 시각이 더해진다. */
export interface RawPost extends RawPostItem {
  experimentId?: number | null
  body?: string | null
  mine?: boolean
  updatedAt?: string | null
  scrapCount?: number
}

/** 서버 PostDtos.CommentResponse. 익명 글의 글쓴이가 쓴 댓글은 author 가 null 이고 anonymousPostAuthor 가 true 다. */
export interface RawComment {
  id: number
  postId?: number | null
  author?: RawAuthor | null
  body?: string | null
  mine?: boolean
  anonymousPostAuthor?: boolean
  createdAt?: string | null
  updatedAt?: string | null
  /** 답글이면 원댓글 id */
  parentId?: number | null
  /** 답글이 남아 자리만 남긴 삭제된 원댓글(본문·작성자 없음) */
  deleted?: boolean
  /** 답글에 단 답글이면 그 상대의 표시 이름 */
  replyTo?: string | null
}

export interface PostItem {
  id: number
  boardType: string
  jobRoleId: number | null
  jobRoleName: string
  title: string
  anonymous: boolean
  author: PostAuthorInfo
  commentCount: number
  createdAt: string | null
  viewCount: number
  likeCount: number
  likedByMe: boolean
  scrappedByMe: boolean
  /** 운영자가 상단에 고정한 글. 목록 맨 위에 압정 아이콘과 함께 보인다. */
  pinned: boolean
}

/** 글 신고 사유 코드. 서버 PostDtos.REPORT_REASONS 와 같다. */
export type ReportReason = 'SPAM' | 'ABUSE' | 'SEXUAL' | 'PRIVACY' | 'OTHER'

/** POST /posts/{id}/like 응답 */
export interface LikeResult {
  liked: boolean
  likeCount: number
}

/** POST /posts/{id}/scrap 응답 */
export interface PostScrapResult {
  scrapped: boolean
  scrapCount: number
}

export interface Post extends PostItem {
  scrapCount: number
  experimentId: number | null
  body: string
  mine: boolean
  updatedAt: string | null
}

export interface PostComment {
  id: number
  postId: number | null
  author: PostAuthorInfo
  body: string
  mine: boolean
  /** 익명 글의 글쓴이가 쓴 댓글. 작성자는 익명으로 보이고 "글쓴이" 칩을 붙인다. */
  anonymousPostAuthor: boolean
  createdAt: string | null
  updatedAt: string | null
  /** 답글이면 원댓글 id, 원댓글이면 null(답글은 1단계) */
  parentId: number | null
  /** 답글이 남아 "삭제된 댓글입니다"로 자리만 남은 원댓글 */
  deleted: boolean
  /** 답글에 단 답글이면 그 상대의 표시 이름(본문 앞 "@닉네임"), 아니면 null */
  replyTo: string | null
}

/** 원댓글 하나와 그 답글들(화면 묶음). */
export interface CommentThread {
  root: PostComment
  replies: PostComment[]
}

/** 게시판 목록 정렬: 최신순(기본)·조회수순·좋아요순 */
export type PostSortValue = 'latest' | 'views' | 'likes'

/** 게시판 검색 범위: 제목+내용(기본)·제목만·내용만 */
export type PostSearchIn = 'title_body' | 'title' | 'body'

/** GET /posts 의 쿼리. 비어 있는 값은 보내지 않는다. */
export interface PostListParams {
  boardType?: string
  jobRoleId?: string
  /** true 면 직무가 없는 글만 */
  noJobRole?: boolean
  keyword?: string
  /** 빼면 제목+내용(title_body) */
  searchIn?: PostSearchIn
  /** 빼면 최신순(latest) */
  sort?: PostSortValue
  page?: number
  size?: number
}

/** GET /posts/{id}/comments 의 쿼리. */
export interface CommentListParams {
  page?: number
  size?: number
}

/** GET /posts/{id}/comments 응답. totalElements 는 삭제된 댓글 자리까지 센 행 수, visibleElements 는 그 자리를 뺀 댓글 수. */
export interface CommentPage<T> extends PageResponse<T> {
  visibleElements: number
}

/** 글 쓰기 화면의 입력값. 선택칸 값이라 직무·실험 번호는 문자열(없으면 빈 문자열)이다. */
export interface PostForm {
  boardType: string
  jobRoleId: string
  experimentId: string
  title: string
  body: string
  anonymous: boolean
  /** 상단 고정(운영자만 보이는 칸). 옛 임시저장에는 없을 수 있다. */
  pinned?: boolean
}

/** 서버 PostDtos.PostRequest. */
export interface PostPayload {
  boardType: string
  jobRoleId: number | null
  experimentId: number | null
  title: string
  body: string
  anonymous: boolean
  /** 빼면 서버가 고정 상태를 그대로 둔다. true 는 운영자만(아니면 403 PIN_ADMIN_ONLY). */
  pinned?: boolean
}

/** 입력칸 이름. 검증·서버 오류를 해당 칸 아래에 보이게 하는 열쇠다. */
export type PostFormField = 'boardType' | 'jobRoleId' | 'experimentId' | 'title' | 'body'

/** { 칸: 문구 }. 오류가 없는 칸은 키가 없거나 빈 문자열이다. */
export type PostFormErrors = Partial<Record<PostFormField, string>>

/** "회고에서 불러오기"로 옮길 수 있는 칸의 열쇠. */
export type RetroPartKey = 'task' | 'actual' | 'difficulty' | 'retryIntent'

export interface RetroPart {
  key: RetroPartKey
  label: string
  defaultOn: boolean
}

/** 커뮤니티 내 활동 종류 (12/21 QA). 서버 PostService.ACTIVITY_TYPES 와 같다. */
export type ActivityType = 'WRITTEN' | 'LIKED' | 'COMMENTED' | 'SCRAPPED'

/** 서버 PostDtos.ActivityCounts (GET /users/me/post-activity). */
export interface RawActivityCounts {
  written?: number | null
  liked?: number | null
  commented?: number | null
  scrapped?: number | null
}

/** 내 활동 종류별 글 수. 댓글 단 글은 글 수(한 글에 댓글이 여러 개여도 1)다. */
export type ActivityCounts = Record<ActivityType, number>
