import type { JobRole } from '@/types/jobRole'
import type { PostSearchIn } from '@/types/community'
import { NO_ROLE_LABEL, NO_ROLE_QUERY } from '@/utils/postRole'

interface PostListChipFilters {
  jobRoleId: string
  keyword: string
  searchIn?: PostSearchIn
}

/**
 * 게시판 목록에 적용한 조건 칩(직무·검색어). 게시판은 조건이 아니라 칩으로 보이지 않는다.
 * 직무 이름을 아직 못 받았으면 "직무"로 보인다. CommunityListView 에서 옮겼다(12/21, 사이드바를 더하며 화면 줄 수를 줄임).
 */
export function postListChips(
  filters: PostListChipFilters,
  roles: JobRole[],
): { key: string; text: string }[] {
  const chips: { key: string; text: string }[] = []
  if (filters.jobRoleId) {
    const text =
      filters.jobRoleId === NO_ROLE_QUERY
        ? NO_ROLE_LABEL
        : (roles.find((role) => String(role.id) === filters.jobRoleId)?.name ?? '직무')
    chips.push({ key: 'jobRoleId', text })
  }
  if (filters.keyword)
    chips.push({
      key: 'keyword',
      text: `${filters.searchIn === 'title' ? '제목: ' : ''}"${filters.keyword}"`,
    })
  return chips
}
