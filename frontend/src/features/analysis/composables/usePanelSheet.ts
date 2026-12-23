import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Tailwind 의 lg(64rem = 1024px) 미만이면 근거 패널을 전체 화면 시트로 보여 준다.
const SHEET_QUERY = '(max-width: 1023px)'

/**
 * 근거 패널(S-11)의 시트 동작. 넓은 화면에서는 오른쪽 칸이고, 좁은 화면에서는 전체 화면 시트다.
 * 시트일 때 본문 스크롤을 잠그고 Tab 이 패널 밖으로 나가지 않게 가둔다. Esc 로 닫고,
 * 열릴 때 제목으로 포커스를 옮기고 닫히면 열기 전에 있던 요소로 돌려 준다.
 */
export function usePanelSheet(
  panelRef: Ref<HTMLElement | null>,
  titleRef: Ref<HTMLElement | null>,
  close: () => void,
  /** false 면 저절로 놓인 칸이라 시트로 바꾸지 않고 초점도 옮기지 않는다 */
  isActive: () => boolean = () => true,
) {
  const media = window.matchMedia(SHEET_QUERY)
  const isSheet = ref(isActive() && media.matches)
  const onMediaChange = (e: MediaQueryListEvent) => {
    isSheet.value = isActive() && e.matches
  }
  media.addEventListener('change', onMediaChange)

  watch(
    isSheet,
    (sheet) => {
      // 저절로 놓인 칸은 스크롤 잠금을 건드리지 않는다(방금 열린 시트의 잠금을 풀어 버린다)
      if (isActive()) document.body.style.overflow = sheet ? 'hidden' : ''
    },
    { immediate: true },
  )

  let opener: Element | null = null
  onMounted(async () => {
    if (!isActive()) return
    opener = document.activeElement
    await nextTick()
    titleRef.value?.focus()
  })

  onBeforeUnmount(() => {
    media.removeEventListener('change', onMediaChange)
    if (!isActive()) return
    document.body.style.overflow = ''
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
  })

  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
      return
    }
    if (e.key !== 'Tab' || !isSheet.value || !panelRef.value) return
    const focusable = [...panelRef.value.querySelectorAll<HTMLElement>(FOCUSABLE)]
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (
      e.shiftKey &&
      (document.activeElement === first || document.activeElement === titleRef.value)
    ) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return { isSheet, onKeydown }
}
