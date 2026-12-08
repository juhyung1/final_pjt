import { nextTick } from 'vue'
import { scrollBehaviorValue } from '@/utils/motion'

// 라벨이 입력칸 위에 있으므로 칸 위로 이만큼 더 올려 보여 준다(px).
const LABEL_ROOM = 24
const HEADER_GAP = 8

function stickyHeaderHeight(): number {
  return document.querySelector('header')?.getBoundingClientRect().height ?? 0
}

/**
 * 제출이 막혔을 때(클라이언트 검증·서버 fieldErrors) 첫 오류 칸(aria-invalid="true")으로 스크롤하고 초점을 준다.
 * 오류 상태가 화면에 반영된 뒤여야 하므로 nextTick 을 기다린다. root 를 주면 그 안에서만 찾는다(모달·폼).
 * root 를 안 주면 열려 있는 모달 안의 오류 칸을 먼저, 없으면 문서 전체에서 찾는다.
 * 이미 화면 안에 보이면 스크롤하지 않고 초점만 옮긴다. 상단바(sticky)에 가리지 않게 높이만큼 비키고,
 * 동작 줄이기 설정이면 부드럽게 움직이지 않는다. 모달 안의 칸은 브라우저가 알아서 보이게 한다.
 */
export async function focusFirstInvalid(root?: ParentNode | null): Promise<boolean> {
  await nextTick()
  const selector = '[aria-invalid="true"]'
  const el = root
    ? root.querySelector<HTMLElement>(selector)
    : (document.querySelector<HTMLElement>(`[role="dialog"] ${selector}`) ??
      document.querySelector<HTMLElement>(selector))
  if (!el) return false
  if (el.closest('[role="dialog"]')) {
    el.focus()
    return true
  }
  const rect = el.getBoundingClientRect()
  const top = stickyHeaderHeight() + HEADER_GAP + LABEL_ROOM
  const isVisible = rect.top >= top && rect.bottom <= window.innerHeight
  if (!isVisible) {
    window.scrollTo({
      top: Math.max(0, window.scrollY + rect.top - top),
      behavior: scrollBehaviorValue(),
    })
  }
  el.focus({ preventScroll: true })
  return true
}
