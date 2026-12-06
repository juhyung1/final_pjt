import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import http, { toApiError } from '@/api/http'
import type { AuthUser } from '@/types/auth'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<AuthUser | null>(null)
  const loaded = ref(false)
  let loadPromise: Promise<AuthUser | null | void> | null = null

  const isLoggedIn = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'ADMIN')

  // 세션 확인. 401 은 "로그인 안 함"일 뿐이라 로그인 화면으로 보내지 않는다.
  // API 명세의 공개 확인용 엔드포인트 GET /auth/me 를 쓴다.
  async function fetchMe() {
    try {
      const { data } = await http.get<AuthUser>('/auth/me', { skipAuthRedirect: true })
      user.value = data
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

  return { user, loaded, isLoggedIn, isAdmin, fetchMe, ensureLoaded, login, logout }
})
