import './styles/tokens.css'
import './styles/fonts.css'
import './styles/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { startBootLoading } from './utils/bootLoading'
import { mountWhenReady } from './utils/mountWhenReady'
import { pendingRequestCount } from './utils/pendingRequests'

const app = createApp(App)

app.use(createPinia())
app.use(router)

// 첫 이동(세션 확인 포함)이 끝난 뒤에 화면을 붙인다. 먼저 붙이면 주소를 직접 열었을 때 RouterView 가 빈 채로 보인다.
// 이동이 실패해도 앱은 떠야 하고, 가드가 오래 멈춰도 빈 화면이 계속되면 안 되므로 성공·실패·제한 시간 중 먼저 오는 때 붙인다.
// 붙기 전부터 첫 데이터가 올 때까지는 index.html 의 로딩 애니메이션이 화면을 덮는다(utils/bootLoading).
const revealWhenLoaded = startBootLoading(pendingRequestCount)
mountWhenReady(router.isReady(), () => {
  app.mount('#app')
  revealWhenLoaded()
})
