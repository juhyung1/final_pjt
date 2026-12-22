import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 페이지 맨 위에 둔 1px 감시 요소(sentinel)가 화면에서 벗어났는지 알려 준다. 스크롤 이벤트를 듣지 않고 IntersectionObserver 하나만 쓴다.
 * 감시 요소에 ref="sentinel" 을 달면 isStuck 이 스크롤한 뒤 true 가 된다(상단바 그림자를 켜는 용도).
 * IntersectionObserver 가 없는 환경에서는 계속 false 라서 그림자만 안 생긴다.
 */
export function useStuckSentinel() {
  const sentinel = ref<HTMLElement | null>(null)
  const isStuck = ref(false)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    if (!sentinel.value || typeof IntersectionObserver === 'undefined') return
    observer = new IntersectionObserver(([entry]) => {
      if (entry) isStuck.value = !entry.isIntersecting && entry.boundingClientRect.top < 0
    })
    observer.observe(sentinel.value)
  })
  onBeforeUnmount(() => observer?.disconnect())

  return { sentinel, isStuck }
}
