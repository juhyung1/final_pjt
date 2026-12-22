import { readonly, ref } from 'vue'

// 잠깐 떴다 사라지는 안내. 모든 안내가 이 하나를 쓰고(모양은 NotificationToast, 5초), 한 번에 하나만 보인다.
export interface ToastLink {
  label: string
  to: { name: string; query?: Record<string, string> }
}

export interface ToastMessage {
  title: string
  description?: string
  /** 설명 줄 끝의 파란 링크("일정 보기") */
  descriptionLink?: ToastLink
  /** 글 옆의 파란 링크("관심 공고 보기 →") */
  link?: ToastLink
  /** 있으면 "보기" 버튼이 이 경로로 이동한다 */
  to?: string
  /** 'top-right' 면 상단바 아래 본문 오른쪽 끝에서 들어온다(새 알림·도우미 답변). 나머지는 화면 아래 가운데. */
  placement?: 'default' | 'content' | 'top-right'
  /** 'top-right' 카드의 제목 위 작은 표시. 없으면 "새 알림" */
  label?: string
  /** 닫기(X)를 눌렀을 때 부른다. 시간이 지나 저절로 사라질 때는 부르지 않는다. */
  onDismiss?: () => void
  /** "보기"·본문을 눌러 이동하기 직전에 부른다(새 알림을 읽음 처리) */
  onOpen?: () => void
  /** 있으면 토스트에 버튼이 붙어 누르면 onClick 을 부르고 토스트를 닫는다("다시 시도"). isUndo 는 흰 밑줄 글자다("실행 취소") */
  action?: { label: string; onClick: () => void; isUndo?: boolean }
  /** 닫기 버튼의 읽는 이름. 없으면 "알림 닫기" */
  closeLabel?: string
}

export const TOAST_SHOW_MS = 5000
const current = ref<ToastMessage | null>(null)
let isPaused = false
let timer: ReturnType<typeof setTimeout> | undefined
let remainingMs = TOAST_SHOW_MS
let startedAt = 0

function hideToast() {
  clearTimeout(timer)
  timer = undefined
  isPaused = false
  current.value = null
}

function startTimer() {
  startedAt = Date.now()
  timer = setTimeout(hideToast, remainingMs)
}

let shownCount = 0

/** 돌려주는 함수는 이 안내가 아직 떠 있을 때만 닫는다(띄운 화면을 떠날 때 쓴다). */
function showToast(message: ToastMessage) {
  const shown = ++shownCount
  clearTimeout(timer)
  current.value = message
  isPaused = false
  remainingMs = TOAST_SHOW_MS
  startTimer()
  return () => {
    if (shown === shownCount) hideToast()
  }
}

// 마우스를 올리거나 키보드 초점이 들어와 있는 동안은 사라지지 않는다. 남은 시간을 기억했다가 이어서 센다.
function pauseToast() {
  if (current.value === null || isPaused) return
  clearTimeout(timer)
  timer = undefined
  remainingMs = Math.max(0, remainingMs - (Date.now() - startedAt))
  isPaused = true
}

function resumeToast() {
  if (current.value === null || !isPaused) return
  isPaused = false
  startTimer()
}

export function useToast() {
  return {
    toast: readonly(current),
    showToast,
    hideToast,
    pauseToast,
    resumeToast,
  }
}
