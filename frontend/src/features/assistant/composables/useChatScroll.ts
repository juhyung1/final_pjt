import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { isScrolledToEnd } from '../assistantConfig'

/**
 * 대화 칸의 스크롤. 패널을 열 때와 말풍선이 늘 때 최신 대화(맨 아래)로 내린다.
 * 패널은 닫으면 사라졌다가 열 때 새로 그려져 스크롤이 맨 위에서 시작하므로, 열릴 때도 내려야 한다.
 * 지난 대화를 '더 보기'로 위에 붙일 때만은 보던 위치를 그대로 둔다.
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

  const lastBubble = () =>
    Array.from(log.value?.querySelectorAll<HTMLElement>('[data-message]') ?? []).at(-1)

  watch(messageCount, async () => {
    // 여기는 화면을 고치기 전이다. '더 보기'가 떠 있었고 마지막 말풍선이 그대로면 위에만 붙은 것이다.
    const box = log.value
    const last = box?.querySelector('[data-has-more]') ? lastBubble() : undefined
    const before = box && last ? { top: last.offsetTop, scrollTop: box.scrollTop } : null
    await nextTick()
    if (before && last && log.value && last === lastBubble()) {
      // 브라우저가 스스로 맞춘 값과 겹치지 않게 더하지 않고 다시 정한다
      log.value.scrollTop = before.scrollTop + last.offsetTop - before.top
      return
    }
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
