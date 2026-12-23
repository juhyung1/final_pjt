import {
  createRouter,
  createWebHistory,
  type RouteLocationNormalized,
  type RouteRecordRaw,
} from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { communityRoutes } from './communityRoutes'
import { coverLetterRoutes } from './coverLetterRoutes'
import { scheduleRoutes } from './scheduleRoutes'
import { githubRoutes } from './githubRoutes'
import { FOOTER_PAGES } from '@/views/legal/footerPages'
import { armRouteReady, scrollBehavior } from './scrollBehavior'
import { safeRedirect } from '@/utils/redirect'
import { forgetReopen, isChunkError, isServerUp, reopenWithNewVersion } from '@/utils/staleChunk'
import { useToast } from '@/features/notification/composables/useToast'
import { loginGateTarget } from '@/utils/accessGate'
import { finishRouteRender, startPageTransition } from '@/composables/useViewTransition'

// S-09(1분 체크아웃)은 모달, S-11(근거 상세)은 패널이라 라우트가 없다.
// meta.public: 비회원도 볼 수 있는 화면(첫 화면·로그인·가입·약관·공유 링크·권한 없음·404). 그 밖의 화면은 비회원이면 로그인으로 보낸다(가드).
// meta.auth: 회원 전용 표시(가드는 public 이 아니면 모두 로그인을 요구한다), meta.admin: 운영자 전용, meta.guestOnly: 로그인하면 볼 필요 없는 화면.
// meta.layout 'landing': 자기 헤더를 쓰는 첫 화면, 'auth': 가운데 카드만 두는 로그인·가입 화면(상단 메뉴 없음).
const routes: RouteRecordRaw[] = [
  // WF01 랜딩. 비회원이 `/` 로 오면 여기로 보낸다(아래 가드). meta.layout 'landing' 은 공통 상단바·하단을 쓰지 않는다.
  {
    path: '/welcome',
    name: 'Landing',
    component: () => import('@/views/landing/WelcomeView.vue'),
    meta: { layout: 'landing', public: true },
  },
  {
    path: '/login',
    name: 'Login',
    component: () => import('@/views/auth/LoginView.vue'),
    meta: { guestOnly: true, public: true, layout: 'auth' },
  },
  {
    path: '/signup',
    name: 'Signup',
    component: () => import('@/views/auth/SignupView.vue'),
    meta: { guestOnly: true, public: true, layout: 'auth' },
  },
  // 비밀번호 찾기: 이메일을 넣으면 재설정 링크를 메일로 보낸다.
  {
    path: '/find-password',
    name: 'FindPassword',
    component: () => import('@/views/auth/FindPasswordView.vue'),
    meta: { guestOnly: true, public: true, layout: 'auth' },
  },
  // 메일의 링크(#token=…)로 새 비밀번호를 정한다. 로그인한 브라우저에서 열 수도 있어 guestOnly 가 아니다.
  {
    path: '/reset-password',
    name: 'ResetPassword',
    component: () => import('@/views/auth/ResetPasswordView.vue'),
    meta: { public: true, layout: 'auth' },
  },
  // 구글로 처음 들어온 사람의 가입(서버 콜백이 여기로 보낸다). 가입 대기는 서버 세션에 있다.
  {
    path: '/signup/google',
    name: 'GoogleSignup',
    component: () => import('@/views/auth/GoogleSignupView.vue'),
    meta: { guestOnly: true, public: true, layout: 'auth' },
  },
  {
    path: '/me',
    name: 'MyPage',
    component: () => import('@/views/auth/MyPageView.vue'),
    meta: { auth: true, footer: 'notice' },
  },
  // 설정(12/22): 개인정보·비밀번호·계정 관리·회원 탈퇴. 나머지는 마이페이지에 있다.
  {
    path: '/settings',
    name: 'Settings',
    component: () => import('@/views/auth/SettingsView.vue'),
    meta: { auth: true, footer: 'notice' },
  },
  {
    path: '/users/:id',
    name: 'UserProfile',
    component: () => import('@/views/auth/UserProfileView.vue'),
    meta: { auth: true },
  },
  {
    path: '/',
    name: 'Home',
    component: () => import('@/views/record/HomeView.vue'),
    meta: { auth: true },
  },
  // S-38 알림 목록. 상단바 벨의 "알림 전체 보기"가 연다.
  {
    path: '/notifications',
    name: 'NotificationList',
    component: () => import('@/views/notification/NotificationListView.vue'),
    meta: { auth: true, footer: 'notice' },
  },
  {
    path: '/experiences',
    name: 'ExperienceList',
    component: () => import('@/views/record/ExperienceListView.vue'),
    meta: { auth: true },
  },
  {
    path: '/experiences/new',
    name: 'ExperienceNew',
    component: () => import('@/views/record/ExperienceFormView.vue'),
    meta: { auth: true, footer: 'notice', stickyBar: true },
  },
  {
    path: '/experiences/:id/edit',
    name: 'ExperienceEdit',
    component: () => import('@/views/record/ExperienceFormView.vue'),
    meta: { auth: true, footer: 'notice', stickyBar: true },
  },
  {
    path: '/experiences/:id',
    name: 'ExperienceDetail',
    component: () => import('@/views/record/ExperienceDetailView.vue'),
    meta: { auth: true },
  },
  {
    path: '/analysis/progress',
    name: 'AnalysisProgress',
    component: () => import('@/views/record/ProgressView.vue'),
    meta: { auth: true },
  },
  {
    path: '/analysis',
    name: 'Analysis',
    component: () => import('@/views/record/AnalysisView.vue'),
    meta: { auth: true },
  },
  {
    path: '/cards',
    name: 'RoleCard',
    component: () => import('@/views/record/RoleCardView.vue'),
    meta: { auth: true },
  },
  {
    path: '/experiments/proposals',
    name: 'ExperimentProposal',
    component: () => import('@/views/record/ExperimentProposalView.vue'),
    meta: { auth: true },
  },
  {
    path: '/experiments',
    name: 'ExperimentList',
    // 챌린지 탭(communityRoutes)과 같은 화면을 쓴다. 그래야 탭을 오갈 때 화면 전환이 없다.
    component: () => import('@/views/record/LabView.vue'),
    meta: { auth: true },
  },
  {
    path: '/experiments/:id',
    name: 'ExperimentDetail',
    component: () => import('@/views/record/ExperimentDetailView.vue'),
    meta: { auth: true },
  },
  {
    path: '/experiments/:id/retro',
    name: 'ExperimentRetro',
    component: () => import('@/views/record/ExperimentRetroView.vue'),
    meta: { auth: true, stickyBar: true },
  },
  {
    path: '/experiments/:id/compare',
    name: 'ExperimentCompare',
    component: () => import('@/views/record/ExperimentCompareView.vue'),
    meta: { auth: true },
  },
  {
    path: '/jobs',
    name: 'JobList',
    component: () => import('@/views/job/JobListView.vue'),
  },
  // D4 직무 비교(S-39). `/jobs/:id` 보다 먼저 둬야 compare 가 직무 id 로 읽히지 않는다. 회원 전용 기능이지만 비회원이 주소로 오면 화면이 로그인 안내를 보인다(meta.auth 없음).
  {
    path: '/jobs/compare',
    name: 'JobCompare',
    // 목록과 비교가 한 화면이 됐다(12/23). 알림·예전 주소는 AI 정리를 바로 보여 준다(ai=1).
    redirect: (to) => ({ name: 'JobList', query: { ...to.query, ai: '1' }, hash: '#compare' }),
  },
  {
    path: '/jobs/:id',
    name: 'JobDetail',
    component: () => import('@/views/job/JobDetailView.vue'),
  },
  {
    path: '/postings',
    name: 'PostingList',
    component: () => import('@/views/job/PostingListView.vue'),
  },
  {
    path: '/postings/:id',
    name: 'PostingDetail',
    component: () => import('@/views/job/PostingDetailView.vue'),
    meta: { footer: 'notice', tint: true },
  },
  {
    path: '/postings/live/:id(\\d+)',
    name: 'LivePostingDetail',
    component: () => import('@/views/job/LivePostingDetailView.vue'),
    meta: { footer: 'notice', tint: true },
  },
  ...coverLetterRoutes,
  ...scheduleRoutes,
  ...githubRoutes,
  {
    path: '/scraps',
    name: 'ScrapList',
    component: () => import('@/views/job/ScrapListView.vue'),
    // 지원 현황은 지원 관리로 합쳤다(12/23). 예전 주소와 알림 링크도 그리로 보낸다
    beforeEnter: (to) =>
      to.query.tab === 'applications'
        ? { name: 'Schedules', query: to.query.status ? { status: to.query.status } : {} }
        : true,
    meta: { auth: true },
  },
  {
    path: '/jobs/:id/gap',
    name: 'JobGap',
    component: () => import('@/views/job/JobGapView.vue'),
    meta: { auth: true },
  },
  // 커뮤니티·챌린지 경로는 communityRoutes.ts 에 모았다 (경로 규칙을 노드 테스트로 확인하려고)
  ...communityRoutes,
  // 하단 링크 정적 안내(공개). 본문은 views/legal/footerPages.ts 에서 채운다.
  ...FOOTER_PAGES.map((page): RouteRecordRaw => ({
    path: page.path,
    name: page.routeName,
    component: () => import('@/views/legal/FooterPageView.vue'),
    meta: { footerPage: page.key, public: true },
  })),
  {
    path: '/team',
    name: 'Team',
    component: () => import('@/views/team/TeamView.vue'),
    meta: { auth: true },
  },
  // 멘토 읽기 전용 공유(JL15): 공유 관리는 회원, 공유 결과 보기는 링크만 있으면 누구나(meta.auth 없음)
  {
    path: '/shares',
    name: 'Shares',
    component: () => import('@/views/share/ShareManageView.vue'),
    meta: { auth: true },
  },
  {
    path: '/shared/:token',
    name: 'SharedResult',
    component: () => import('@/views/share/SharedResultView.vue'),
    meta: { header: 'minimal', public: true },
  },
  {
    path: '/admin/postings',
    name: 'AdminPosting',
    component: () => import('@/views/admin/AdminPostingView.vue'),
    meta: { admin: true },
  },
  {
    path: '/admin/requirements',
    name: 'AdminRequirement',
    component: () => import('@/views/admin/AdminRequirementView.vue'),
    meta: { admin: true },
  },
  {
    path: '/admin/challenges',
    name: 'AdminChallenge',
    component: () => import('@/views/admin/AdminChallengeView.vue'),
    meta: { admin: true },
  },
  {
    path: '/admin/dashboard',
    name: 'AdminDashboard',
    component: () => import('@/views/admin/AdminDashboardView.vue'),
    meta: { admin: true },
  },
  {
    path: '/admin/users',
    name: 'AdminUser',
    component: () => import('@/views/admin/AdminUserView.vue'),
    meta: { admin: true },
  },
  {
    path: '/admin/settings',
    name: 'AdminSetting',
    component: () => import('@/views/admin/AdminSettingView.vue'),
    meta: { admin: true },
  },
  // 권한 없음(운영자 전용 화면에 일반 회원이 온 경우)
  {
    path: '/forbidden',
    name: 'Forbidden',
    component: () => import('@/views/ForbiddenView.vue'),
    meta: { public: true },
  },
  // 없는 경로. 맨 마지막에 둔다.
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { public: true },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior,
})

// 마지막으로 가려던 곳. 늦게 끝난 일(아래 onError)이 그 뒤의 이동을 덮지 않게 한다.
let latestTo: RouteLocationNormalized | undefined
router.beforeEach((to) => {
  latestTo = to
})

// 가드는 세션 확인(GET /auth/me)을 앱 시작 후 한 번만 기다린다.
router.beforeEach(async (to) => {
  armRouteReady()
  const auth = useAuthStore()
  await auth.ensureLoaded()

  // 비회원 첫 화면은 랜딩이다. 로그인 화면으로 바로 보내지 않는다.
  if (to.name === 'Home' && !auth.isLoggedIn) return { name: 'Landing' }

  // 로그인 전용: 공개 화면(meta.public)이 아니면 비회원은 로그인으로 보내고, 로그인 뒤 원래 경로로 돌아오게 한다(운영자 화면 포함).
  // 예전에는 meta.auth 화면만 잠금 화면(LockedPage)을 보였고 공고·직무·커뮤니티는 열려 있었다.
  const gate = loginGateTarget(to.meta, auth.isLoggedIn, to.fullPath)
  if (gate) return gate
  // 로그인한 일반 회원이 운영자 화면에 오면 403(권한 없음) 화면으로 보낸다.
  if (to.meta.admin && !auth.isAdmin) {
    return { name: 'Forbidden' }
  }
  // 이미 로그인했으면 로그인·가입 화면 대신 돌아갈 곳(redirect, 같은 사이트 경로만) 또는 홈으로 보낸다.
  if (to.meta.guestOnly && auth.isLoggedIn) {
    return safeRedirect(to.query.redirect)
  }
})

// 앱 안의 화면 이동은 모두 같은 전환(View Transitions)으로 한다. 목록 카드 → 상세는 제목도 이어진다. 지원하지 않으면 아무것도 하지 않아 기존 페이드가 쓰인다.
// 가드 리다이렉트가 끝난 뒤(beforeResolve)에 시작해야 이동이 확정된 경우에만 전환이 돈다.
router.beforeResolve((to, from) => startPageTransition(to, from))
router.afterEach((to) => finishRouteRender(to))

// 배포 전에 열어 둔 탭은 옛 화면 파일을 찾다가 이동에 실패한다. 가려던 주소를 새 버전으로 다시 연다.
// 화면을 떠나도 되는지 묻는 확인(onBeforeRouteLeave)은 파일을 받기 전에 끝나 있어 쓰던 글을 묻지 않고 버리지 않는다.
router.afterEach((_to, _from, failure) => {
  if (!failure) forgetReopen(() => window.sessionStorage)
})
router.onError(async (error, to) => {
  if (!isChunkError(error)) return
  const result = await reopenWithNewVersion(to.fullPath, {
    storage: () => window.sessionStorage,
    isServerUp,
    isCurrent: () => latestTo === to,
    open: (path) => window.location.assign(path),
  })
  if (result !== 'failed') return
  useToast().showToast({
    title: '화면을 불러오지 못했어요',
    description: '인터넷 연결을 확인하고 다시 시도해 주세요.',
    action: { label: '다시 시도', onClick: () => window.location.assign(to.fullPath) },
  })
})

export default router
