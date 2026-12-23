import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import http, { authGuard, toApiError } from '@/api/http'
import { markOnboardingSeen as saveOnboardingSeen } from '@/api/users'
import type { AuthUser } from '@/types/auth'
import { sessionUserFrom } from '@/utils/sessionUser'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const loaded = ref(false)
  let loadPromise: Promise<AuthUser | null | void> | null = null

  const isLoggedIn = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'ADMIN')

  // 세션 확인. 비회원은 200 + 빈 본문이다(D-20). 예전 서버의 401 도 "로그인 안 함"으로 본다.
  // API 명세의 공개 확인용 엔드포인트 GET /auth/me 를 쓴다.
  // 로그인·로그아웃하면 authGuard 번호가 오른다. 그 전에 보낸 /me 응답은 낡은 것이라 store 에 쓰지 않는다.
  async function fetchMe() {
    const generation = authGuard.current()
    try {
      const { data } = await http.get<AuthUser | ''>('/auth/me', { skipAuthRedirect: true })
      if (authGuard.isCurrent(generation)) user.value = sessionUserFrom(data)
    } catch (error) {
      if (toApiError(error).status !== 401) throw error
      if (authGuard.isCurrent(generation)) user.value = null
    } finally {
      loaded.value = true
    }
    return user.value
  }

  // 앱 시작 후 한 번만 세션을 확인한다(실패하면 다음에 다시). 라우터 가드가 호출한다.
  function ensureLoaded() {
    loadPromise ??= fetchMe().catch(() => {
      // 서버에 연결하지 못해도 화면은 열리게 한다(지금 아는 값 그대로). 비회원으로 굳지 않게 다음 이동 때 다시 확인한다.
      // 그 사이 로그인했을 수 있어 user 는 지우지 않는다.
      loadPromise = null
      loaded.value = true
    })
    return loadPromise
  }

  // 세션 중에 서버가 역할을 바꾼 경우(멘토 승인·회수) 캐시된 ensureLoaded 와 상관없이 다시 읽는다.
  // 실패하면(네트워크 등) 지금 값을 그대로 둔다.
  async function refreshUser() {
    try {
      await fetchMe()
    } catch {
      // 다음 기회에 다시 맞춘다.
    }
  }

  async function login(loginId: string, password: string) {
    const { data } = await http.post<AuthUser>(
      '/auth/login',
      { loginId, password },
      { skipAuthRedirect: true },
    )
    authGuard.invalidate()
    user.value = data
    loaded.value = true
    return data
  }

  // 서버가 세션을 끝낸 뒤에만 화면의 로그인 상태를 지운다. 실패했는데 지우면 세션이 살아 있는 채 로그아웃된 것처럼 보인다.
  // 401 은 이미 끝난 세션이라 성공으로 본다.
  async function logout() {
    try {
      await http.post('/auth/logout', null, { skipAuthRedirect: true })
    } catch (error) {
      if (toApiError(error).status !== 401) throw error
    }
    authGuard.invalidate()
    user.value = null
  }

  // 첫 둘러보기를 봤다고 계정에 남긴다. 화면은 바로 "봄"으로 바꾸고(다시 안 뜨게), 저장이 실패해도 둘러보기를 막지 않는다.
  // 실패하면 다음 로그인 때 한 번 더 뜰 수 있다(브라우저 캐시가 같은 브라우저에서는 막는다).
  async function markOnboardingSeen() {
    if (!user.value || user.value.onboardingSeen === true) return
    user.value = { ...user.value, onboardingSeen: true }
    try {
      await saveOnboardingSeen()
    } catch {
      // 저장 실패는 조용히 넘긴다.
    }
  }

  return { user, loaded, isLoggedIn, isAdmin, fetchMe, ensureLoaded, refreshUser, login, logout, markOnboardingSeen }
})
