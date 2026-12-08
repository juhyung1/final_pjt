import { readonly, ref } from 'vue'
import type { IconName } from '@/utils/icons'

// Figma "토스트 / AI 작업 완료": 오른쪽 위에 잠깐 떴다 사라지는 안내 한 줄. 한 번에 하나만 보인다.
// 새 알림은 벨 배지만 바뀌고, AI 작업 완료·실패만 이 토스트로도 알린다(S-31 메모).
export interface ToastMessage {
  title: string
  description?: string
  /** 있으면 "보기" 버튼이 이 경로로 이동한다 */
  to?: string
  /** 제목 앞 아이콘(기본 ai-success) */
  icon?: IconName
  /** 'content' 면 본문 위쪽(상단바 바로 아래, 공개 프로필의 "이미 팔로우한 회원이에요"), 기본은 알림 토스트 위치 */
  placement?: 'default' | 'content'
  /** 있으면 토스트에 버튼이 붙어 누르면 onClick 을 부르고 토스트를 닫는다("다시 시도") */
  action?: { label: string; onClick: () => void }
}

const SHOW_MS = 6000
const current = ref<ToastMessage | null>(null)
let timer: ReturnType<typeof setTimeout> | undefined

function hideToast() {
  clearTimeout(timer)
  timer = undefined
  current.value = null
}

function showToast(message: ToastMessage) {
  clearTimeout(timer)
  current.value = message
  timer = setTimeout(hideToast, SHOW_MS)
}

export function useToast() {
  return { toast: readonly(current), showToast, hideToast }
}
