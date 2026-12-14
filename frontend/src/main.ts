import './styles/tokens.css'
import './styles/fonts.css'
import './styles/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)

// 첫 이동(세션 확인 포함)이 끝난 뒤에 화면을 붙인다. 먼저 붙이면 주소를 직접 열었을 때 RouterView 가 빈 채로 보인다.
// 이동이 실패해도 앱은 떠야 하므로 성공·실패와 관계없이 붙인다.
router.isReady().finally(() => app.mount('#app'))
