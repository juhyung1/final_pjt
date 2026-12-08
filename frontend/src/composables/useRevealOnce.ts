import { computed, onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

/**
 * 화면 아래쪽 구역이 처음 보일 때 한 번만 나타나게 한다(투명 → 불투명, 아래 8px → 제자리, 300ms). 나타난 뒤에는 다시 숨기지 않는다.
 * 숨김은 JS 가 켜진 뒤에만 건다. IntersectionObserver 가 없거나 움직임 줄이기 설정이거나 이미 화면 안에 있으면 처음부터 그대로 보인다.
 * 반환한 class 문자열을 구역 요소에 붙인다(`:class="reveal"`). 값은 main.css 의 reveal·reveal-hidden.
 */
export function useRevealOnce(target: Ref<HTMLElement | null>, threshold = 0.15) {
  const isArmed = ref(false)
  const isHidden = ref(false)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    const el = target.value
    if (!el || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // 첫 화면에 이미 걸쳐 있으면 숨기지 않는다(깜빡임 방지)
    if (el.getBoundingClientRect().top < window.innerHeight * (1 - threshold)) return
    isArmed.value = true
    isHidden.value = true
    observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        isHidden.value = false
        observer?.disconnect()
        observer = undefined
      },
      { threshold },
    )
    observer.observe(el)
  })
  onBeforeUnmount(() => observer?.disconnect())

  return computed(() => (isArmed.value ? (isHidden.value ? 'reveal reveal-hidden' : 'reveal') : ''))
}
