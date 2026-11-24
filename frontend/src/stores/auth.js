import { defineStore } from 'pinia'
import * as authApi from '@/api/authApi'
import { isServerUnavailable } from '@/api/http'

let restoring = null // 여러 곳에서 동시에 불러도 확인 요청은 한 번만

/**
 * 로그인 상태. 토큰은 HttpOnly 쿠키라 JS에서 읽지 않고, 서버가 준 `Me` 만 보관한다.
 */
export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null, // Me: { userId, loginId, name, nickname, role, allergyConfigured }
    restored: false, // 로그인 여부를 확인했는지. 서버가 꺼져 있어 확인 못 하면 false로 남아 화면 이동 때 다시 확인
    restoreTried: false, // 확인을 한 번이라도 시도했는지 (재확인은 화면 이동을 막지 않게 하려고)
  }),
  getters: {
    isLoggedIn: (s) => s.user !== null,
    isAdmin: (s) => s.user?.role === 'ADMIN',
  },
  actions: {
    /**
     * 쿠키가 유효하면 사용자 정보 복구. 401 등 서버가 답한 경우만 '로그인 안 함'으로 확정하고,
     * 서버가 꺼졌거나 5xx면 로그아웃으로 보지 않고 다음에 다시 확인한다.
     */
    restore() {
      if (this.restored) return Promise.resolve()
      restoring ??= (async () => {
        try {
          this.user = await authApi.getMe()
          this.restored = true
        } catch (e) {
          this.user = null
          if (!isServerUnavailable(e.apiError)) this.restored = true
        } finally {
          this.restoreTried = true
          restoring = null
        }
      })()
      return restoring
    },
    async login(loginId, password) {
      this.user = await authApi.login(loginId, password)
      this.restored = true
    },
    /** 가입 성공 시 서버가 로그인 쿠키도 발급한다 */
    async signup(form) {
      this.user = await authApi.signup(form)
      this.restored = true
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
      this.restored = true
    },
  },
})
