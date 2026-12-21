import type { ActivityType } from '@/types/community'
import type { Option } from '@/types/common'

// 커뮤니티 사이드바 인기글·내 활동 규칙 (12/21 QA). 서버 PostService.POPULAR_DAYS·ACTIVITY_TYPES 와 같은 값이다.
// http 를 부르지 않아 node 테스트(tests/community-sidebar.test.mjs)가 바로 불러 확인한다.

/** 인기글은 최근 며칠 안에 쓴 글에서 고르나 */
export const POPULAR_DAYS = 7

/** 내 활동 종류. 사이드바 줄과 내 활동 화면 탭이 이 순서로 보인다. */
export const ACTIVITY_TYPES: Option<ActivityType>[] = [
  { value: 'WRITTEN', label: '내가 쓴 글' },
  { value: 'LIKED', label: '좋아요한 글' },
  { value: 'COMMENTED', label: '댓글 단 글' },
  { value: 'SCRAPPED', label: '스크랩한 글' },
]

export const DEFAULT_ACTIVITY: ActivityType = 'WRITTEN'

/** 종류별 빈 목록 문구 */
export const ACTIVITY_EMPTY: Record<ActivityType, string> = {
  WRITTEN: '아직 쓴 글이 없어요.',
  LIKED: '아직 좋아요한 글이 없어요.',
  COMMENTED: '아직 댓글을 단 글이 없어요.',
  SCRAPPED: '아직 스크랩한 글이 없어요.',
}

export const isActivityType = (value: string): value is ActivityType =>
  ACTIVITY_TYPES.some((type) => type.value === value)

/** 주소 쿼리 type 을 종류로 읽는다. 모르는 값이면 내가 쓴 글. */
export const activityFromQuery = (value: string): ActivityType =>
  isActivityType(value) ? value : DEFAULT_ACTIVITY
