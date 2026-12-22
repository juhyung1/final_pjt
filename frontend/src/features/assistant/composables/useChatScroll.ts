import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { isScrolledToEnd } from '../assistantConfig'

/**
 * 대화 칸의 스크롤. 패널을 열 때와 말풍선이 늘 때 최신 대화(맨 아래)로 내린다.
 * 패널은 닫으면 사라졌다가 열 때 새로 그려져 스크롤이 맨 위에서 시작하므로, 열릴 때도 내려야 한다.
 * 맨 아래를 보던 중에 패널 크기를 바꾸면 계속 맨 아래에 둔다(위를 읽던 중이면 그대로 둔다).
 */
export function useChatScroll(log: Ref<HTMLElement | null>, messageCount: () => number) {
  let isAtEnd = true
  let observer: ResizeObserver | undefined

  function toLatest() {
    log.value?.scrollTo({ top: log.value.scrollHeight })
  }
  function onScroll() {
    if (log.value) isAtEnd = isScrolledToEnd(log.value)
  }

  watch(messageCount, async () => {
    await nextTick()
    toLatest()
  })
  onMounted(() => {
    toLatest()
    const element = log.value
    if (!element) return
    element.addEventListener('scroll', onScroll, { passive: true })
    observer = new ResizeObserver(() => {
      if (isAtEnd) toLatest()
    })
    observer.observe(element)
  })
  onBeforeUnmount(() => {
    log.value?.removeEventListener('scroll', onScroll)
    observer?.disconnect()
  })
}
