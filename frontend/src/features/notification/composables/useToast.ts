import { readonly, ref } from 'vue'

// Figma "토스트 / AI 작업 완료": 오른쪽 위에 잠깐 떴다 사라지는 안내 한 줄. 한 번에 하나만 보인다.
// 새 알림은 벨 배지만 바뀌고, AI 작업 완료·실패만 이 토스트로도 알린다(S-31 메모).
export interface ToastMessage {
  title: string
  description?: string
  /** 있으면 "보기" 버튼이 이 경로로 이동한다 */
  to?: string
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
