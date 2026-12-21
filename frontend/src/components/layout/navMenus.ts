// 상단바·모바일 메뉴·하단 탭바가 같이 쓰는 메뉴 목록과 "현재 위치" 판단. 화면 쪽 값은 Figma "상단바 / 메뉴 항목"·"모바일 / 하단 탭바".
import type { IconName } from '@/utils/icons'

export interface NavMenu {
  label: string
  to: string
  /** 이 메뉴가 "현재 위치"로 표시될 경로 접두사. 홈은 정확히 '/' 일 때만 */
  match: string[]
  /** 아래 경로는 빼고 이 경로와 정확히 같을 때만 "현재 위치"(직무 목록 /jobs 는 직무 비교, 그 아래 직무 상세는 직무 분석) */
  exact?: string[]
  /** match 에 걸려도 "현재 위치"로 보지 않을 경로. 정확히 같을 때만 뺀다(직무 분석 아래의 직무 목록·직무 비교 화면) */
  exclude?: string[]
  /** 있으면 메뉴를 눌러도 이동하지 않고 하위 메뉴를 펼친다(Figma "상단바 / 커뮤니티 하위 메뉴" 모양). 모바일 전체 메뉴는 이름 아래에 들여 쓴다 */
  children?: NavLinkItem[]
}

export interface NavLinkItem {
  to: string
  title: string
  description?: string
}

export interface TabItem extends NavMenu {
  icon: IconName
}

// 커뮤니티는 펼침 없이 게시판(`/community`)으로 바로 간다. 챌린지는 실험실(`/experiments/challenges`) 탭이라 여기에 없다.
export const COMMUNITY_MATCH = ['/community']

// 채용 공고는 누르면 하위 메뉴가 펼쳐진다(12/21 QA: 상단바에서 관심 공고로 가는 길이 없었다. 사용자 결정으로 누르면 펼치는 방식).
// 관심 공고·내 일정은 회원 전용이라 비회원이 누르면 라우터가 로그인으로 보낸다.
export const POSTING_CHILDREN: NavLinkItem[] = [
  { to: '/postings', title: '공고 검색', description: '등록 공고와 공공기관 공고' },
  { to: '/scraps', title: '관심 공고', description: '저장한 공고와 지원 현황' },
  { to: '/schedules', title: '내 일정', description: '지원 일정과 마감' },
]

export const MENUS: NavMenu[] = [
  { label: '홈', to: '/', match: [] },
  { label: '경험 기록', to: '/experiences', match: ['/experiences'] },
  {
    label: '직무 분석',
    to: '/analysis',
    match: ['/analysis', '/jobs', '/cards'],
    exclude: ['/jobs', '/jobs/compare'],
  },
  // 비교 화면은 직무 두 개(a·b)를 골라야 열린다. 고르는 곳은 직무 목록이라 메뉴는 목록으로 보내고,
  // 메뉴를 누른 뒤 도착하는 목록(/jobs)과 비교 화면에서 강조한다. 직무 상세(/jobs/:id)는 분석에서도 들어가서 직무 분석에 둔다.
  { label: '직무 비교', to: '/jobs', match: ['/jobs/compare'], exact: ['/jobs'] },
  { label: '실험실', to: '/experiments', match: ['/experiments'] },
  {
    label: '채용 공고',
    to: '/postings',
    match: ['/postings', '/scraps', '/schedules'],
    children: POSTING_CHILDREN,
  },
  { label: '커뮤니티', to: '/community', match: COMMUNITY_MATCH },
]
export const ADMIN_MENU: NavMenu = { label: '운영', to: '/admin/postings', match: ['/admin'] }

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
  // 주소 끝의 '/'(예: /jobs/)는 같은 화면이라 떼고 비교한다.
  const current = path.length > 1 ? path.replace(/\/+$/, '') || '/' : path
  if (menu.exclude?.includes(current)) return false
  if (menu.exact?.includes(current)) return true
  return menu.to === '/' ? current === '/' : pathMatches(current, menu.match)
}
