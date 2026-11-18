import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { fetchCsrf, setAuthFailureHandler } from './api/http'
import { useAuthStore } from './stores/auth'
import './assets/main.css'
import './assets/form.css'

const app = createApp(App)
const pinia = createPinia()
app.use(pinia)
app.use(router)

// 토큰 재발급까지 실패하면 로그인 상태를 비우고 로그인 화면으로
setAuthFailureHandler(() => {
  useAuthStore().clear()
  const current = router.currentRoute.value
  if (current.meta.requiresAuth) {
    router.push({ name: 'login', query: { redirect: current.fullPath } })
  }
})

// XSRF-TOKEN 쿠키를 먼저 받아 둔 뒤 마운트 (실패해도 조회 화면은 동작)
fetchCsrf().finally(() => app.mount('#app'))
