import { onBeforeUnmount, onMounted, ref } from 'vue'
import { nextScrollAnchor, nextScrollHidden } from '@/utils/scrollHide'

// 화면을 내려 읽는 동안 떠 있는 버튼이 글을 가리지 않게 숨길지 알려 준다. 올리면 다시 보인다.
export function useScrollHide() {
  const isHidden = ref(false)
  let anchor = 0
  let frame = 0

  function update() {
    frame = 0
    const y = window.scrollY
    isHidden.value = nextScrollHidden(isHidden.value, anchor, y)
    anchor = nextScrollAnchor(anchor, y)
  }
  function onScroll() {
    if (frame === 0) frame = requestAnimationFrame(update)
  }

  onMounted(() => {
    anchor = window.scrollY
    window.addEventListener('scroll', onScroll, { passive: true })
  })
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', onScroll)
    if (frame !== 0) cancelAnimationFrame(frame)
  })
  return isHidden
}
