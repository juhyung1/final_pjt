// 게시판 목록의 정렬 옵션·검사(Vue 와 무관). node 테스트로 확인한다.
// 값은 GET /posts 의 sort 와 같다(백엔드 PostService.SORTS). 정렬은 조건이 아니라서 "조건 지우기"·"전체 해제"가 지우지 않는다.
import type { Option } from '@/types/common'
import type { PostSortValue } from '@/types/community'

export const DEFAULT_POST_SORT: PostSortValue = 'latest'

export const POST_SORTS: Option<PostSortValue>[] = [
  { value: 'latest', label: '최신순' },
  { value: 'views', label: '조회수순' },
  { value: 'likes', label: '좋아요순' },
  { value: 'scraps', label: '스크랩순' },
]

export const isPostSort = (value: string): value is PostSortValue =>
  POST_SORTS.some((sort) => sort.value === value)

/** 주소 쿼리의 sort. 없거나 모르는 값이면 최신순. */
export const toPostSort = (value: string): PostSortValue =>
  isPostSort(value) ? value : DEFAULT_POST_SORT

/** 주소 쿼리에 적을 값. 기본값(최신순)은 빈 문자열이라 setQuery 가 키를 지운다. */
export const postSortQuery = (sort: PostSortValue): string =>
  sort === DEFAULT_POST_SORT ? '' : sort
