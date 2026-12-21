import { onBeforeUnmount, ref } from 'vue'

// 화면 폭 조건(media query)이 맞는지. 창 크기를 바꾸면 따라 바뀐다.
export function useMediaQuery(query: string) {
  const media = typeof window !== 'undefined' ? window.matchMedia(query) : null
  const matches = ref(media?.matches ?? false)
  const onChange = (event: MediaQueryListEvent) => {
    matches.value = event.matches
  }
  media?.addEventListener('change', onChange)
  onBeforeUnmount(() => media?.removeEventListener('change', onChange))
  return matches
}
