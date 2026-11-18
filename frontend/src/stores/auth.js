import { defineStore } from 'pinia'
import * as authApi from '@/api/authApi'

/**
 * 로그인 상태. 토큰은 HttpOnly 쿠키라 JS에서 읽지 않고, 서버가 준 `Me` 만 보관한다.
 */
export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null, // Me: { userId, loginId, name, nickname, role, allergyConfigured }
    restored: false,
  }),
  getters: {
    isLoggedIn: (s) => s.user !== null,
    isAdmin: (s) => s.user?.role === 'ADMIN',
  },
  actions: {
    /** 새로고침 후 1회: 쿠키가 유효하면 사용자 정보 복구 */
    async restore() {
      if (this.restored) return
      try {
        this.user = await authApi.getMe()
      } catch {
        this.user = null
      } finally {
        this.restored = true
      }
    },
    async login(loginId, password) {
      this.user = await authApi.login(loginId, password)
    },
    /** 가입 성공 시 서버가 로그인 쿠키도 발급한다 */
    async signup(form) {
      this.user = await authApi.signup(form)
    },
    async logout() {
      try {
        await authApi.logout()
      } finally {
        this.clear()
      }
    },
    /** 닉네임 변경 등 내 정보가 바뀌었을 때 */
    setUser(me) {
      this.user = me
    },
    clear() {
      this.user = null
    },
  },
})
