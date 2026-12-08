import { onBeforeUnmount, ref } from 'vue'

// 화면 너비가 lg(1024px) 이상인지. 모바일에서는 접히고 데스크톱에서는 늘 펼쳐 둘 영역(필터 등)에 쓴다.
const QUERY = '(min-width: 1024px)'

export function useIsDesktop() {
  const media = typeof window !== 'undefined' ? window.matchMedia(QUERY) : null
  const isDesktop = ref(media?.matches ?? true)
  const onChange = (event: MediaQueryListEvent) => {
    isDesktop.value = event.matches
  }
  media?.addEventListener('change', onChange)
  onBeforeUnmount(() => media?.removeEventListener('change', onChange))
  return isDesktop
}
