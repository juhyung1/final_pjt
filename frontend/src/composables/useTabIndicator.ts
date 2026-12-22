import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, watch, type Ref } from 'vue'
import { syncObserved, tabIndicatorStyle, tabRectFromBounds, type TabRect } from '@/utils/tabIndicator'

/**
 * 탭 묶음에서 눌린 탭(`data-tab-active="true"`) 밑을 따라 미끄러지는 표시 막대 하나를 위해 그 탭의 위치를 잰다.
 * 컨테이너는 position 이 있어야 하고(relative), 막대는 그 안의 absolute 요소다. 처음 잰 값에는 전환 없이 바로 놓고
 * (왼쪽 끝에서 미끄러져 오지 않게), 그 뒤 값이 바뀔 때만 isAnimated 로 전환을 켠다.
 * 글꼴이 늦게 로드되거나 창 크기가 바뀌거나 건수가 늦게 채워져 탭 폭이 달라지면 ResizeObserver 로 다시 잰다.
 * 컨테이너 크기는 그대로인데 탭 폭만 바뀔 수 있어서 탭(`data-tab-active` 를 가진 요소)도 하나씩 지켜보고,
 * 탭이 늘거나 줄면 지켜보는 목록을 맞춘다.
 * 움직임 줄이기 설정은 base.css 가 전환 시간을 줄여 처리한다.
 */
export function useTabIndicator(container: Ref<HTMLElement | null>, activeKey: () => unknown) {
  const rect = ref<TabRect | null>(null)
  const isAnimated = ref(false)
  let observer: ResizeObserver | undefined
  const observedTabs = new Set<Element>()

  function observeTabs() {
    if (!observer || !container.value) return false
    const resize = observer
    // 안쪽 여백·테두리로 칸이 커질 때도 알아야 해서 border-box 로 지켜본다(기본값은 글자 영역만 본다).
    const tabs = {
      observe: (el: Element) => resize.observe(el, { box: 'border-box' }),
      unobserve: (el: Element) => resize.unobserve(el),
    }
    return syncObserved(tabs, observedTabs, container.value.querySelectorAll('[data-tab-active]'))
  }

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
      observeTabs()
    }
  })
  // 탭 목록이 바뀐 때만 다시 잰다(항상 재면 새 값이 다시 그리기를 불러 끝없이 돈다)
  onUpdated(() => {
    if (observeTabs()) measure()
  })
  onBeforeUnmount(() => {
    observer?.disconnect()
    observedTabs.clear()
  })

  watch(activeKey, async () => {
    await nextTick()
    measure()
  })

  const style = computed(() => tabIndicatorStyle(rect.value))
  return { style, isAnimated }
}
