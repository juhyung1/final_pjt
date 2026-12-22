import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { ShallowRef, WatchSource } from 'vue'
import { heldHeight } from '@/utils/scrollHold'

/**
 * 탭·보기를 바꿀 때 스크롤 자리를 지킨다. 새 내용이 짧거나 불러오는 동안 문서가 짧아지면 브라우저가 스크롤을 위로 당기므로,
 * 바뀌기 직전에 지금 자리에 필요한 만큼만 상자의 최소 높이를 잡아 둔다. 위로 올리면 그만큼 풀려 빈자리가 남지 않는다.
 * 돌려주는 style 을 box 요소에 붙인다.
 */
export function useScrollHold(
  box: Readonly<ShallowRef<HTMLElement | null>>,
  switched: WatchSource,
) {
  const held = ref(0)

  function needed(): number {
    if (!box.value) return 0
    return heldHeight({
      scrollY: window.scrollY,
      viewportHeight: window.innerHeight,
      documentHeight: document.documentElement.scrollHeight,
      boxHeight: box.value.offsetHeight,
    })
  }
  function onScroll() {
    if (held.value > 0) held.value = Math.min(held.value, needed())
  }

  // 화면을 다시 그리기 전(flush: 'pre')에 재야 바뀌기 전 높이를 알 수 있다
  watch(switched, () => {
    held.value = needed()
  })
  onMounted(() => window.addEventListener('scroll', onScroll, { passive: true }))
  onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))

  return computed(() => (held.value > 0 ? { minHeight: `${held.value}px` } : undefined))
}
