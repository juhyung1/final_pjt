// 상단바·모바일 메뉴·하단 탭바가 같이 쓰는 메뉴 목록과 "현재 위치" 판단. 화면 쪽 값은 Figma "상단바 / 메뉴 항목"·"모바일 / 하단 탭바".
import type { IconName } from '@/utils/icons'

export interface NavMenu {
  label: string
  to: string
  /** 이 메뉴가 "현재 위치"로 표시될 경로 접두사. 홈은 정확히 '/' 일 때만 */
  match: string[]
}

export interface NavLinkItem {
  to: string
  title: string
  description?: string
}

export interface TabItem extends NavMenu {
  icon: IconName
}

export const MENUS: NavMenu[] = [
  { label: '홈', to: '/', match: [] },
  { label: '경험 기록', to: '/experiences', match: ['/experiences'] },
  { label: '직무 분석', to: '/analysis', match: ['/analysis', '/jobs', '/cards'] },
  { label: '실험실', to: '/experiments', match: ['/experiments'] },
  { label: '채용 공고', to: '/postings', match: ['/postings', '/scraps', '/schedules'] },
]
export const ADMIN_MENU: NavMenu = { label: '운영', to: '/admin/postings', match: ['/admin'] }
export const COMMUNITY_MATCH = ['/community', '/challenges']

// Figma "상단바 / 커뮤니티 하위 메뉴"
export const COMMUNITY_ITEMS: NavLinkItem[] = [
  { to: '/community', title: '게시판', description: '자유 글·질문' },
  { to: '/community/challenges', title: '챌린지', description: '함께 하는 실험 챌린지' },
]

// Figma "상단바 / 내 계정" 은 알약 하나뿐이고 펼친 메뉴 프레임이 없다. 지금 경로가 있는 화면을 모아 임시로 만들었다.
export const ACCOUNT_ITEMS: NavLinkItem[] = [
  { to: '/me', title: '마이페이지', description: '내 정보·관심 직무' },
  { to: '/schedules', title: '내 일정', description: '지원 일정과 마감' },
  { to: '/team', title: '팀', description: '함께 하는 팀' },
  { to: '/shares', title: '공유 관리', description: '멘토에게 보낸 링크' },
  { to: '/github', title: 'GitHub 연결', description: '근거 링크 가져오기' },
]

// Figma "모바일 / 하단 탭바": 홈·경험 기록·직무 분석·채용 공고·내 일정
export const TABS: TabItem[] = [
  { label: '홈', to: '/', match: [], icon: 'home' },
  { label: '경험 기록', to: '/experiences', match: ['/experiences'], icon: 'pencil' },
  { label: '직무 분석', to: '/analysis', match: ['/analysis', '/jobs', '/cards'], icon: 'chart' },
  { label: '채용 공고', to: '/postings', match: ['/postings', '/scraps'], icon: 'briefcase' },
  { label: '내 일정', to: '/schedules', match: ['/schedules'], icon: 'calendar' },
]

export function pathMatches(path: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

export function isMenuActive(menu: NavMenu, path: string): boolean {
  return menu.to === '/' ? path === '/' : pathMatches(path, menu.match)
}
