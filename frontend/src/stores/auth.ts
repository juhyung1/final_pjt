import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import http, { toApiError } from '@/api/http'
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
  async function fetchMe() {
    try {
      const { data } = await http.get<AuthUser | ''>('/auth/me', { skipAuthRedirect: true })
      user.value = sessionUserFrom(data)
    } catch (error) {
      if (toApiError(error).status !== 401) throw error
      user.value = null
    } finally {
      loaded.value = true
    }
    return user.value
  }

  // 앱 시작 후 한 번만 세션을 확인한다. 라우터 가드가 호출한다.
  function ensureLoaded() {
    loadPromise ??= fetchMe().catch(() => {
      // 서버에 연결하지 못해도 화면은 열리게 한다(비로그인으로 취급).
      user.value = null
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
    user.value = data
    loaded.value = true
    return data
  }

  async function logout() {
    try {
      await http.post('/auth/logout', null, { skipAuthRedirect: true })
    } finally {
      user.value = null
    }
  }

  return { user, loaded, isLoggedIn, isAdmin, fetchMe, ensureLoaded, refreshUser, login, logout }
})
