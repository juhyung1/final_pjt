import { onMounted, watch } from 'vue'
import type { ShallowRef } from 'vue'
import { useRoute } from 'vue-router'

/** 가로로 밀어 보는 메뉴 줄에서 지금 항목(aria-current)이 화면 밖에 있으면 줄만 옆으로 밀어 보이게 한다(문서는 움직이지 않는다). */
export function useRevealCurrent(list: Readonly<ShallowRef<HTMLElement | null>>) {
  const route = useRoute()
  function reveal() {
    const row = list.value
    const active = row?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!row || !active || row.scrollWidth <= row.clientWidth) return
    const gap = active.getBoundingClientRect().left - row.getBoundingClientRect().left
    row.scrollLeft += gap - (row.clientWidth - active.offsetWidth) / 2
  }
  onMounted(reveal)
  watch(() => route.fullPath, reveal, { flush: 'post' })
}
