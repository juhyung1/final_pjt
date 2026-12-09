import { readonly, ref } from 'vue'

// 모든 화면이 같은 값을 보도록 모듈에 하나만 둔다. 이벤트는 앱이 켜진 동안 한 번만 단다.
const isOnline = ref(typeof navigator === 'undefined' ? true : navigator.onLine)
let isWatching = false

function watchOnce() {
  if (isWatching || typeof window === 'undefined') return
  isWatching = true
  window.addEventListener('online', () => (isOnline.value = true))
  window.addEventListener('offline', () => (isOnline.value = false))
}

/** navigator.onLine 을 반응형으로. 오프라인 띠(AppOfflineBanner)와 API 오류 안내가 쓴다. */
export function useOnlineStatus() {
  watchOnce()
  return { isOnline: readonly(isOnline) }
}
