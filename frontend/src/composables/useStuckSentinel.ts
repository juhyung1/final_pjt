import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 페이지 맨 위에 둔 1px 감시 요소(sentinel)가 화면에서 벗어났는지 알려 준다. 스크롤 이벤트를 듣지 않고 IntersectionObserver 하나만 쓴다.
 * 감시 요소에 ref="sentinel" 을 달면 isStuck 이 스크롤한 뒤 true 가 된다(상단바 그림자를 켜는 용도).
 * IntersectionObserver 가 없는 환경에서는 계속 false 라서 그림자만 안 생긴다.
 * stickyTop 을 주면(상단바 아래에 붙는 막대) 감시 요소가 그 높이(px)보다 위로 올라갔을 때 true 가 된다.
 */
export function useStuckSentinel(stickyTop: () => number = () => 0) {
  const sentinel = ref<HTMLElement | null>(null)
  const isStuck = ref(false)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    if (!sentinel.value || typeof IntersectionObserver === 'undefined') return
    // 위쪽 경계를 stickyTop 만큼 내려, 상단바에 가려지는 순간부터 "붙었다"로 본다.
    observer = new IntersectionObserver(
      ([entry]) => {
        if (entry)
          isStuck.value = !entry.isIntersecting && entry.boundingClientRect.top < stickyTop()
      },
      { rootMargin: `-${Math.round(stickyTop())}px 0px 0px 0px` },
    )
    observer.observe(sentinel.value)
  })
  onBeforeUnmount(() => observer?.disconnect())

  return { sentinel, isStuck }
}
