import { safeRedirect } from './redirect.ts'

/**
 * 비회원이 회원 전용 화면(meta.auth)에 오면 로그인 화면으로 보내지 않고, 그 자리에서 잠금 화면(LockedPage)을 보여 준다.
 * 여기에는 "어느 화면이 잠기는지", "로그인 뒤 돌아올 주소", "화면별 안내 문구"를 순수 함수로 둔다(노드 테스트 가능).
 */

export type LockedPlaceholder = 'list' | 'detail' | 'form'

export interface LockedPageInfo {
  title: string
  description: string
  placeholder: LockedPlaceholder
}

/** 비로그인이고 회원 전용(meta.auth)일 때만 잠근다. 운영자 화면(meta.admin)은 기존처럼 로그인으로 보낸다. */
export function isLockedRoute(meta: Record<string, unknown>, isLoggedIn: boolean): boolean {
  return !isLoggedIn && meta.auth === true && meta.admin !== true
}

/** 돌아갈 곳(?redirect=)이 로그인해야 열리는 화면인지. 다른 사이트 주소 같은 막힌 값은 아니라고 본다. */
export function isMemberPath(
  redirect: unknown,
  metaOf: (path: string) => Record<string, unknown>,
): boolean {
  const path = safeRedirect(redirect, '')
  if (!path) return false
  const meta = metaOf(path)
  return meta.auth === true || meta.admin === true
}

/** 로그인(또는 가입) 화면 주소. 돌아올 곳(현재 경로)이 같은 사이트 경로일 때만 redirect 쿼리를 붙인다. */
export function authLocation(
  target: 'login' | 'signup',
  fullPath: unknown,
): { path: string; query?: { redirect: string } } {
  const path = target === 'login' ? '/login' : '/signup'
  const redirect = safeRedirect(fullPath, '')
  return redirect ? { path, query: { redirect } } : { path }
}

const page = (
  title: string,
  description: string,
  placeholder: LockedPlaceholder,
): LockedPageInfo => ({
  title,
  description,
  placeholder,
})

const LOCKED_PAGES: Record<string, LockedPageInfo> = {
  MyPage: page('마이페이지', '내 활동과 관심 직무를 관리하는 화면이에요.', 'form'),
  Settings: page('설정', '개인정보와 비밀번호, 계정을 관리하는 화면이에요.', 'form'),
  UserProfile: page('프로필', '다른 사용자의 프로필과 공개한 기록을 보는 화면이에요.', 'detail'),
  NotificationList: page('알림', '분석 완료와 새 소식을 한곳에서 모아 보는 화면이에요.', 'list'),
  ExperienceList: page('내 경험', '내가 쌓은 경험 기록을 모아 보고 정리하는 화면이에요.', 'list'),
  ExperienceNew: page('경험 기록하기', '프로젝트와 활동 경험을 기록하는 화면이에요.', 'form'),
  ExperienceEdit: page('경험 수정', '기록한 경험을 고치는 화면이에요.', 'form'),
  ExperienceDetail: page(
    '경험 상세',
    '기록한 경험과 분석 근거를 자세히 보는 화면이에요.',
    'detail',
  ),
  AnalysisProgress: page(
    'AI 분석 진행',
    'AI가 내 경험을 분석하는 진행 상황을 보는 화면이에요.',
    'detail',
  ),
  Analysis: page('역량 분석', '내 경험에서 읽어 낸 역량과 근거를 보는 화면이에요.', 'list'),
  RoleCard: page('직무 카드', '내 경험으로 만든 직무별 카드를 보는 화면이에요.', 'list'),
  ExperimentProposal: page(
    '실험 제안',
    '부족한 역량을 채울 작은 실험을 제안받는 화면이에요.',
    'list',
  ),
  ExperimentList: page('내 실험', '진행 중인 실험과 지난 실험을 모아 보는 화면이에요.', 'list'),
  ExperimentDetail: page('실험 상세', '실험의 목표와 진행 기록을 보는 화면이에요.', 'detail'),
  ExperimentRetro: page('실험 회고', '끝난 실험을 돌아보고 배운 점을 남기는 화면이에요.', 'form'),
  ExperimentCompare: page('실험 비교', '실험 전후의 변화를 나란히 비교하는 화면이에요.', 'detail'),
  ScrapList: page('스크랩', '관심 공고를 모아 두고 다시 보는 화면이에요.', 'list'),
  JobGap: page(
    '직무 격차 분석',
    '공고가 요구하는 역량과 내 역량의 차이를 보는 화면이에요.',
    'detail',
  ),
  Team: page('팀 공유', '팀과 함께 보는 기록 공유 화면이에요.', 'list'),
  Shares: page('공유 관리', '멘토에게 공유한 기록을 관리하는 화면이에요.', 'list'),
  PostNew: page('글쓰기', '커뮤니티에 글을 남기는 화면이에요.', 'form'),
  PostEdit: page('글 수정', '내가 쓴 글을 고치는 화면이에요.', 'form'),
  CommunityActivity: page(
    '내 활동',
    '내가 쓴 글과 좋아요·댓글·스크랩한 글을 모아 보는 화면이에요.',
    'list',
  ),
  ChallengeList: page('챌린지', '함께 도전하는 챌린지를 둘러보는 화면이에요.', 'list'),
  ChallengeDetail: page('챌린지 상세', '챌린지의 규칙과 참여 현황을 보는 화면이에요.', 'detail'),
  CoverLetterList: page(
    '자소서',
    '공고마다 쓰던 자소서를 모아 보고 이어서 쓰는 화면이에요.',
    'list',
  ),
  CoverLetter: page('자기소개서', '공고에 맞춰 내 경험으로 자기소개서를 쓰는 화면이에요.', 'form'),
  GithubConnect: page(
    'GitHub 연결',
    'GitHub 계정을 연결해 활동을 경험으로 가져오는 화면이에요.',
    'form',
  ),
  Schedules: page('지원 관리', '지원 상태와 마감일을 한곳에서 보는 화면이에요.', 'list'),
}

const FALLBACK_PAGE = page(
  '회원 전용 화면',
  '내 기록과 분석을 이어서 볼 수 있는 화면이에요.',
  'list',
)

/** 라우트 이름으로 잠금 화면에 보일 제목·안내를 찾는다. 없으면 공통 문구. */
export function lockedPageInfo(routeName: unknown): LockedPageInfo {
  return (typeof routeName === 'string' && LOCKED_PAGES[routeName]) || FALLBACK_PAGE
}
