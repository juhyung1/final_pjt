import { readonly, ref } from 'vue'
import type { IconName } from '@/utils/icons'

// Figma "토스트 / AI 작업 완료": 오른쪽 위에 잠깐 떴다 사라지는 안내 한 줄. 한 번에 하나만 보인다.
// 새 알림은 벨 배지만 바뀌고, AI 작업 완료·실패만 이 토스트로도 알린다(S-38 메모).
export interface ToastMessage {
  title: string
  description?: string
  /** 있으면 "보기" 버튼이 이 경로로 이동한다 */
  to?: string
  /** 제목 앞 아이콘(기본 ai-success) */
  icon?: IconName
  /**
   * 'content' 면 본문 위쪽(상단바 바로 아래, 공개 프로필의 "이미 팔로우한 회원이에요"), 'top-right' 면 오른쪽 위에서 들어온다(새 알림),
   * 기본은 왼쪽 아래(AI 작업 완료 등).
   */
  placement?: 'default' | 'content' | 'top-right'
  /** 'top-right' 카드의 제목 위 작은 표시. 없으면 "새 알림" */
  label?: string
  /** 닫기(X)를 눌렀을 때 부른다. 시간이 지나 저절로 사라질 때는 부르지 않는다. */
  onDismiss?: () => void
  /** "보기"·본문을 눌러 이동하기 직전에 부른다(새 알림을 읽음 처리) */
  onOpen?: () => void
  /** 있으면 토스트에 버튼이 붙어 누르면 onClick 을 부르고 토스트를 닫는다("다시 시도") */
  action?: { label: string; onClick: () => void }
}

export const TOAST_SHOW_MS = 6000
const current = ref<ToastMessage | null>(null)
// 새 토스트마다 1 씩 늘어 남은 시간 막대를 처음부터 다시 그리게 한다(key)
const toastId = ref(0)
const isPaused = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let remainingMs = TOAST_SHOW_MS
let startedAt = 0

function hideToast() {
  clearTimeout(timer)
  timer = undefined
  isPaused.value = false
  current.value = null
}

function startTimer() {
  startedAt = Date.now()
  timer = setTimeout(hideToast, remainingMs)
}

function showToast(message: ToastMessage) {
  clearTimeout(timer)
  current.value = message
  toastId.value += 1
  isPaused.value = false
  remainingMs = TOAST_SHOW_MS
  startTimer()
}

// 마우스를 올리거나 키보드 초점이 들어와 있는 동안은 사라지지 않는다. 남은 시간을 기억했다가 이어서 센다.
function pauseToast() {
  if (current.value === null || isPaused.value) return
  clearTimeout(timer)
  timer = undefined
  remainingMs = Math.max(0, remainingMs - (Date.now() - startedAt))
  isPaused.value = true
}

function resumeToast() {
  if (current.value === null || !isPaused.value) return
  isPaused.value = false
  startTimer()
}

export function useToast() {
  return {
    toast: readonly(current),
    toastId: readonly(toastId),
    isPaused: readonly(isPaused),
    showToast,
    hideToast,
    pauseToast,
    resumeToast,
  }
}
