import { onBeforeUnmount, onMounted, type Ref } from 'vue'

// 오른쪽 위 알림 카드가 챗봇 머리말의 닫기 버튼을 덮지 않게, 머리말 아래쪽 위치를 CSS 변수로 알린다.
// NotificationToast 가 이 값보다 아래에 카드를 놓는다. 챗봇이 닫히면 변수를 지워 원래 자리로 돌아간다.
const CLEARANCE_VAR = '--assistant-alert-top'
const GAP = 8
/** 머리말이 이보다 아래에 있으면 상단바 아래에 뜬 카드(여러 줄 포함)와 겹치지 않는다 */
const ALERT_AREA_BOTTOM = 280

export function useAlertClearance(panel: Ref<HTMLElement | null>) {
  const root = document.documentElement
  let observer: ResizeObserver | undefined

  function update() {
    const header = panel.value?.querySelector('header')?.getBoundingClientRect()
    if (header && header.top < ALERT_AREA_BOTTOM) {
      root.style.setProperty(CLEARANCE_VAR, `${Math.ceil(header.bottom + GAP)}px`)
    } else {
      root.style.removeProperty(CLEARANCE_VAR)
    }
  }

  onMounted(() => {
    update()
    observer = new ResizeObserver(update)
    if (panel.value) observer.observe(panel.value)
    window.addEventListener('resize', update)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    window.removeEventListener('resize', update)
    root.style.removeProperty(CLEARANCE_VAR)
  })
}
