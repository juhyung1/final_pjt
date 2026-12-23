// 게시판 검색 범위의 옵션·검사(Vue 와 무관). node 테스트로 확인한다.
// 값은 GET /posts 의 searchIn 과 같다(백엔드 PostService.SEARCH_INS).
import type { Option } from '@/types/common'
import type { PostSearchIn } from '@/types/community'

export const DEFAULT_SEARCH_IN: PostSearchIn = 'title_body'

export const SEARCH_INS: Option<PostSearchIn>[] = [
  { value: 'title_body', label: '제목+내용' },
  { value: 'title', label: '제목' },
  { value: 'body', label: '내용' },
]

/** 주소 쿼리의 searchIn. 없거나 모르는 값이면 제목+내용. */
export const toSearchIn = (value: string): PostSearchIn =>
  SEARCH_INS.find((option) => option.value === value)?.value ?? DEFAULT_SEARCH_IN

/** 주소 쿼리에 적을 값. 기본값은 빈 문자열이라 setQuery 가 키를 지운다. */
export const searchInQuery = (value: string): string =>
  toSearchIn(value) === DEFAULT_SEARCH_IN ? '' : value
