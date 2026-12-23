// 상단바·모바일 메뉴·하단 탭바가 같이 쓰는 메뉴 목록과 "현재 위치" 판단. 화면 쪽 값은 Figma "상단바 / 메뉴 항목"·"모바일 / 하단 탭바".
import type { IconName } from '@/utils/icons'

export interface NavMenu {
  label: string
  to: string
  /** 이 메뉴가 "현재 위치"로 표시될 경로 접두사. 홈은 정확히 '/' 일 때만 */
  match: string[]
  /** match 에 걸려도 "현재 위치"로 보지 않을 경로. 정확히 같을 때만 뺀다(진행 기록은 경험 기록 메뉴, 커뮤니티 활동은 마이페이지다) */
  exclude?: string[]
  /** 세부 메뉴. 데스크톱은 상단 메뉴에 마우스를 올리거나 초점이 가면 모든 메뉴의 세부 메뉴를 한 패널에 펼친다(AppNav).
   * 상단 메뉴 자체를 누르면 to 로 간다. 모바일 전체 메뉴는 이름 아래에 들여 쓴다 */
  children?: NavLinkItem[]
}

export interface NavLinkItem {
  to: string
  title: string
  /** to 가 아니어도 지금 화면으로 표시할 경로(직무 비교: 직무를 고르는 화면으로 보내고, 비교 결과 화면에서도 강조) */
  activePath?: string
}

interface MenuPlace {
  path: string
  fullPath: string
}

export interface TabItem extends NavMenu {
  icon: IconName
}

// 챌린지는 실험실(`/experiments/challenges`) 탭이라 여기에 없다.
// 내 팀(/team)은 팀 모집 아래에 있어서 커뮤니티 메뉴로 본다(12/23).
export const COMMUNITY_MATCH = ['/community', '/team']

// 이름은 화면 제목과 같게 둔다(12/22 피드백: 누른 이름과 열린 화면의 제목이 달랐다). 설명 글은 두지 않는다.
// 커뮤니티 게시판(api/posts.ts BOARD_TYPES 와 같은 값·순서. 노드 테스트가 이 파일을 불러서 http 를 끌어오는 api 파일은 import 하지 않는다)
export const COMMUNITY_CHILDREN: NavLinkItem[] = [
  { to: '/community?board=REVIEW', title: '실험 후기' },
  { to: '/community?board=MENTOR_QA', title: '멘토 Q&A' },
  { to: '/community?board=FREE', title: '자유 게시판' },
  { to: '/community?board=TEAM_RECRUIT', title: '팀 모집' },
]

export const POSTING_CHILDREN: NavLinkItem[] = [
  { to: '/postings', title: '등록 공고' },
  { to: '/postings?tab=live', title: '실시간 공고' },
  { to: '/scraps', title: '관심 공고' },
  { to: '/cover-letters', title: '자소서' },
  { to: '/schedules', title: '지원 관리' },
]

// 12/21 사용자 결정(상단바 개편): 홈 메뉴는 빼고 로고로 홈에 간다. 메뉴에 마우스를 올리면 모든 메뉴의 세부 메뉴가 한 패널에 보이고,
// 상단 메뉴를 누르면 첫 화면으로 간다.
// 12/22 사용자 결정: 서비스 기능은 메뉴에 두고 줄 길이를 비슷하게 맞춘다(3~5개, 12/23 자소서를 더해 채용 공고만 6개). 내 활동·GitHub 연결처럼 개인에게 속한 것은 마이페이지에 둔다(내 팀은 12/23에 커뮤니티로 옮겼다). 같은 목록이 화면 왼쪽 사이드바에도 나온다.
export const MENUS: NavMenu[] = [
  {
    label: '경험 기록',
    to: '/experiences',
    match: ['/experiences', '/analysis/progress'],
    children: [
      { to: '/experiences', title: '경험 목록' },
      { to: '/experiences/new', title: '새 경험 기록' },
      { to: '/analysis/progress', title: '진행 기록' },
    ],
  },
  {
    label: '직무 분석',
    to: '/analysis',
    match: ['/analysis', '/jobs', '/cards', '/shares'],
    exclude: ['/analysis/progress'],
    children: [
      { to: '/analysis', title: '내 직무 분석' },
      // 비교는 직무 두 개를 골라야 열려서(파라미터 없는 /jobs/compare 는 빈 화면) 직무를 고르는 /jobs 로 보낸다.
      { to: '/jobs', title: '직무 목록·비교', activePath: '/jobs/compare' },
      { to: '/cards', title: '직무 희망 카드' },
      { to: '/shares', title: '공유 관리' },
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
    match: ['/postings', '/scraps', '/cover-letters', '/schedules'],
    children: POSTING_CHILDREN,
  },
  {
    label: '커뮤니티',
    to: '/community',
    match: COMMUNITY_MATCH,
    exclude: ['/community/activity'],
    // 게시판 목록(COMMUNITY_CHILDREN)은 화면 제목·글쓰기와 같이 쓰므로 게시판이 아닌 내 팀은 여기서만 더한다.
    children: [...COMMUNITY_CHILDREN, { to: '/team', title: '내 팀' }],
  },
]
export const ADMIN_MENU: NavMenu = {
  label: '운영',
  to: '/admin/postings',
  match: ['/admin'],
  children: [
    { to: '/admin/postings', title: '공고 관리' },
    { to: '/admin/requirements', title: '추출 검수' },
    { to: '/admin/challenges', title: '챌린지 등록' },
    { to: '/admin/dashboard', title: '대시보드' },
    { to: '/admin/users', title: '회원 권한' },
    { to: '/admin/settings', title: '운영 설정' },
  ],
}

// 마이페이지와 설정(12/22): 상단 메뉴에는 없다. 설정은 화면 왼쪽 목록(SectionSidebar), 마이페이지는 상자 위 밑줄 탭(MyPageTabs, 12/23)이 쓴다. ?tab= 항목은 고른 것만 보이고, 커뮤니티 활동·GitHub 연결은 자기 화면으로 간다.
export const MY_PAGE_MENU: NavMenu = {
  label: '마이페이지',
  to: '/me',
  match: ['/me', '/community/activity', '/github'],
  children: [
    { to: '/me', title: '활동 요약' },
    { to: '/me?tab=roles', title: '관심 직무' },
    { to: '/me?tab=limits', title: '실험 제약' },
    { to: '/community/activity', title: '커뮤니티 활동' },
    { to: '/github', title: 'GitHub 연결' },
    { to: '/me?tab=backup', title: '기록 백업' },
  ],
}
export const SETTINGS_MENU: NavMenu = {
  label: '설정',
  to: '/settings',
  match: ['/settings'],
  children: [
    { to: '/settings', title: '개인정보' },
    { to: '/settings?tab=password', title: '비밀번호' },
    { to: '/settings?tab=account', title: '계정 관리' },
  ],
}

// 이름(닉네임)을 누르면 펼쳐지는 메뉴. 설정은 상단바의 톱니바퀴로 간다. 모바일 전체 메뉴에는 둘 다 둔다.
export const ACCOUNT_ITEMS: NavLinkItem[] = [{ to: '/me', title: '마이페이지' }]
export const SETTINGS_ITEM: NavLinkItem = { to: '/settings', title: '설정' }

// Figma "모바일 / 하단 탭바": 홈·경험 기록·직무 분석·채용 공고·지원 관리
export const TABS: TabItem[] = [
  { label: '홈', to: '/', match: [], icon: 'home' },
  { label: '경험 기록', to: '/experiences', match: MENUS[0].match, icon: 'pencil' },
  {
    label: '직무 분석',
    to: '/analysis',
    match: MENUS[1].match,
    exclude: MENUS[1].exclude,
    icon: 'chart',
  },
  {
    label: '채용 공고',
    to: '/postings',
    match: ['/postings', '/scraps', '/cover-letters'],
    icon: 'briefcase',
  },
  { label: '지원 관리', to: '/schedules', match: ['/schedules'], icon: 'calendar' },
]

export function pathMatches(path: string, prefixes: string[]): boolean {
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
}

// 경로가 같고 쿼리로 갈리는 화면. 어느 쿼리 값이 어떤 세부 메뉴인지 여기서만 정한다.
// 값이 없거나 모르는 값이면 화면과 같이 첫 항목(기본 화면)으로 본다.
const VARIANT_KEYS: Record<string, string> = {
  '/postings': 'tab',
  '/community': 'board',
  '/me': 'tab',
  '/settings': 'tab',
}
const ALL_CHILDREN = [...MENUS, ADMIN_MENU, MY_PAGE_MENU, SETTINGS_MENU].flatMap(
  (menu) => menu.children ?? [],
)
const pathOf = (url: string) => url.split(/[?#]/)[0]
const queryOf = (url: string, name: string) =>
  new URLSearchParams(url.split('#')[0].split('?')[1] ?? '').get(name)
const trimSlash = (path: string) => (path.length > 1 ? path.replace(/\/+$/, '') || '/' : path)

/** 세부 메뉴가 지금 화면인지. 경로가 정확히 같아야 하고, 쿼리로 갈리는 화면(VARIANT_KEYS)은 그 값만 본다
 * (직무·검색어·쪽 번호가 붙어도 같은 화면이다). */
export function isChildActive(child: NavLinkItem, path: string, fullPath: string): boolean {
  const current = trimSlash(path)
  if (current === child.activePath) return true
  const base = pathOf(child.to)
  if (current !== base) return false
  const key = VARIANT_KEYS[base]
  if (!key) return true
  const siblings = ALL_CHILDREN.filter((item) => pathOf(item.to) === base)
  const value = queryOf(fullPath, key)
  const active = siblings.find((item) => queryOf(item.to, key) === value) ?? siblings[0]
  return active.to === child.to
}

/** 두 주소가 서로 다른 세부 메뉴인지(등록 공고 → 실시간 공고처럼 쿼리만 바뀌는 이동도 본다). 이런 이동은 맨 위에서 시작한다. */
export function isMenuChange(to: MenuPlace, from: MenuPlace): boolean {
  const menuOf = ({ path, fullPath }: MenuPlace) =>
    ALL_CHILDREN.find((child) => isChildActive(child, path, fullPath))?.to
  return menuOf(to) !== menuOf(from)
}

/** 왼쪽 사이드바에 보일 메뉴. 세부 메뉴로 바로 가는 화면에서만 나오고, 글·공고 상세나 회고 같은 안쪽 화면에서는 없다. */
export function sectionOf(path: string, fullPath: string): NavMenu | null {
  return (
    [...MENUS, ADMIN_MENU, MY_PAGE_MENU, SETTINGS_MENU].find((menu) =>
      menu.children?.some((child) => isChildActive(child, path, fullPath)),
    ) ?? null
  )
}

/** 게시판 목록의 화면 제목(= 메뉴의 게시판 이름). board 가 없거나 모르는 값이면 첫 게시판 */
export function boardTitleOf(fullPath: string): string {
  const active = COMMUNITY_CHILDREN.find((child) => isChildActive(child, '/community', fullPath))
  return (active ?? COMMUNITY_CHILDREN[0]).title
}

export function isMenuActive(menu: NavMenu, path: string): boolean {
  // 주소 끝의 '/'(예: /jobs/)는 같은 화면이라 떼고 비교한다.
  const current = trimSlash(path)
  if (menu.exclude?.includes(current)) return false
  return menu.to === '/' ? current === '/' : pathMatches(current, menu.match)
}
