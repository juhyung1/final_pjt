import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { tabIndicatorStyle, tabRectFromBounds, type TabRect } from '@/utils/tabIndicator'

/**
 * 탭 묶음에서 눌린 탭(`data-tab-active="true"`) 밑을 따라 미끄러지는 표시 막대 하나를 위해 그 탭의 위치를 잰다.
 * 컨테이너는 position 이 있어야 하고(relative), 막대는 그 안의 absolute 요소다. 처음 잰 값에는 전환 없이 바로 놓고
 * (왼쪽 끝에서 미끄러져 오지 않게), 그 뒤 값이 바뀔 때만 isAnimated 로 전환을 켠다.
 * 글꼴이 늦게 로드되거나 창 크기가 바뀌어 탭 폭이 달라지면 ResizeObserver 로 다시 잰다.
 * 움직임 줄이기 설정은 base.css 가 전환 시간을 줄여 처리한다.
 */
export function useTabIndicator(container: Ref<HTMLElement | null>, activeKey: () => unknown) {
  const rect = ref<TabRect | null>(null)
  const isAnimated = ref(false)
  let observer: ResizeObserver | undefined

  function measure() {
    const box = container.value
    const el = box?.querySelector<HTMLElement>('[data-tab-active="true"]')
    rect.value =
      box && el
        ? tabRectFromBounds(
            el.getBoundingClientRect(),
            box.getBoundingClientRect(),
            {
              left: box.scrollLeft,
              top: box.scrollTop,
            },
            {
              // 테두리 두께(없으면 0). absolute 막대는 테두리 안쪽에서 시작한다.
              left: box.clientLeft,
              top: box.clientTop,
            },
          )
        : null
  }

  onMounted(() => {
    measure()
    // 첫 배치가 그려진 뒤에야 전환을 켠다
    requestAnimationFrame(() => {
      isAnimated.value = true
    })
    if (typeof ResizeObserver !== 'undefined' && container.value) {
      observer = new ResizeObserver(measure)
      observer.observe(container.value)
    }
  })
  onBeforeUnmount(() => observer?.disconnect())

  watch(activeKey, async () => {
    await nextTick()
    measure()
  })

  const style = computed(() => tabIndicatorStyle(rect.value))
  return { style, isAnimated }
}
