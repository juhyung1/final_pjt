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
  /** 세부 메뉴. 데스크톱은 상단 메뉴에 마우스를 올리거나 초점이 가면 모든 메뉴의 세부 메뉴를 한 패널에 펼친다(AppNav).
   * 상단 메뉴 자체를 누르면 to 로 간다. 모바일 전체 메뉴는 이름 아래에 들여 쓴다 */
  children?: NavLinkItem[]
}

export interface NavLinkItem {
  to: string
  title: string
  description?: string
  /** to 가 아니어도 지금 화면으로 표시할 경로(직무 비교: 직무를 고르는 목록으로 보내고, 비교 결과 화면에서도 강조) */
  activePath?: string
}

export interface TabItem extends NavMenu {
  icon: IconName
}

// 커뮤니티는 펼침 없이 게시판(`/community`)으로 바로 간다. 챌린지는 실험실(`/experiments/challenges`) 탭이라 여기에 없다.
export const COMMUNITY_MATCH = ['/community']

// 커뮤니티 게시판(api/posts.ts BOARD_TYPES 와 같은 값·순서. 노드 테스트가 이 파일을 불러서 http 를 끌어오는 api 파일은 import 하지 않는다)
export const COMMUNITY_CHILDREN: NavLinkItem[] = [
  { to: '/community?board=REVIEW', title: '실험 후기' },
  { to: '/community?board=MENTOR_QA', title: '멘토 Q&A' },
  { to: '/community?board=FREE', title: '자유' },
  { to: '/community?board=TEAM_RECRUIT', title: '팀 모집' },
]

// 채용 공고 세부 메뉴(12/21 QA: 상단바에서 관심 공고로 가는 길이 없었다). 관심 공고·내 일정은 회원 전용이라 비회원이 누르면 라우터가 로그인으로 보낸다.
// 같은 날 나중 결정(사용자 피드백)으로 "누르면 펼침"은 "올리면 전체 세부 메뉴 패널 + 누르면 이동"으로 바뀌었다(MENUS 위 설명).
export const POSTING_CHILDREN: NavLinkItem[] = [
  { to: '/postings', title: '공고 검색', description: '등록 공고와 공공기관 공고' },
  { to: '/scraps', title: '관심 공고', description: '저장한 공고와 지원 현황' },
  { to: '/schedules', title: '내 일정', description: '지원 일정과 마감' },
]

// 12/21 사용자 결정(상단바 개편): 홈 메뉴는 빼고 로고로 홈에 간다. 메뉴에 마우스를 올리면 모든 메뉴의 세부 메뉴가 한 패널에 보이고,
// 상단 메뉴를 누르면 첫 화면으로 간다. 직무 비교는 직무 분석의 세부 메뉴로 옮겼다(비교는 직무 두 개를 고르는 직무 목록에서 시작한다).
export const MENUS: NavMenu[] = [
  {
    label: '경험 기록',
    to: '/experiences',
    match: ['/experiences'],
    children: [
      { to: '/experiences', title: '경험 목록' },
      { to: '/experiences/new', title: '새 경험 기록' },
    ],
  },
  {
    label: '직무 분석',
    to: '/analysis',
    match: ['/analysis', '/jobs', '/cards'],
    children: [
      { to: '/analysis', title: '내 직무 분석' },
      { to: '/cards', title: '직무 카드' },
      { to: '/jobs', title: '직무 목록' },
      // 비교는 직무 두 개를 골라야 열려서(파라미터 없는 /jobs/compare 는 빈 화면) 고르는 곳인 직무 목록으로 보낸다.
      // 화면은 직무 목록과 같으므로 mode=compare 로 어느 메뉴로 왔는지 구분해 직무 비교를 강조한다.
      { to: '/jobs?mode=compare', title: '직무 비교', activePath: '/jobs/compare' },
    ],
  },
  {
    label: '실험실',
    to: '/experiments',
    match: ['/experiments'],
    children: [
      { to: '/experiments', title: '내 실험' },
      { to: '/experiments/proposals', title: '실험 제안' },
      { to: '/experiments/challenges', title: '챌린지' },
    ],
  },
  {
    label: '채용 공고',
    to: '/postings',
    match: ['/postings', '/scraps', '/schedules'],
    children: POSTING_CHILDREN,
  },
  {
    label: '커뮤니티',
    to: '/community',
    match: COMMUNITY_MATCH,
    children: COMMUNITY_CHILDREN,
  },
]
export const ADMIN_MENU: NavMenu = {
  label: '운영',
  to: '/admin/postings',
  match: ['/admin'],
  children: [
    { to: '/admin/postings', title: '공고' },
    { to: '/admin/requirements', title: '요구사항' },
    { to: '/admin/challenges', title: '챌린지' },
    { to: '/admin/dashboard', title: '대시보드' },
    { to: '/admin/users', title: '회원' },
  ],
}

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

const queryOf = (url: string, name: string) =>
  new URLSearchParams(url.split('#')[0].split('?')[1] ?? '').get(name)
const boardOf = (url: string) => queryOf(url, 'board')
const isCompareMode = (url: string) => queryOf(url, 'mode') === 'compare'

function currentBoard(fullPath: string): string | null {
  const board = boardOf(fullPath)
  const known = COMMUNITY_CHILDREN.some((c) => boardOf(c.to) === board)
  return known ? board : boardOf(COMMUNITY_CHILDREN[0].to)
}

/** 세부 메뉴가 지금 화면인지. 커뮤니티 게시판은 경로와 board 값만 본다(직무·검색어·쪽 번호가 붙어도 같은 게시판).
 * board 가 없거나 모르는 값이면 목록 화면(usePostList)처럼 첫 게시판으로 본다. 직무 목록과 직무 비교는 경로가 같아 mode 로 나눈다.
 * 나머지는 경로가 정확히 같을 때만 본다. */
export function isChildActive(child: NavLinkItem, path: string, fullPath: string): boolean {
  const current = path.length > 1 ? path.replace(/\/+$/, '') || '/' : path
  if (current === child.activePath) return true
  const base = child.to.split('?')[0]
  if (current !== base) return false
  if (base === '/jobs') return isCompareMode(child.to) === isCompareMode(fullPath)
  return !child.to.includes('?') || boardOf(child.to) === currentBoard(fullPath)
}

export function isMenuActive(menu: NavMenu, path: string): boolean {
  // 주소 끝의 '/'(예: /jobs/)는 같은 화면이라 떼고 비교한다.
  const current = path.length > 1 ? path.replace(/\/+$/, '') || '/' : path
  if (menu.exclude?.includes(current)) return false
  if (menu.exact?.includes(current)) return true
  return menu.to === '/' ? current === '/' : pathMatches(current, menu.match)
}
