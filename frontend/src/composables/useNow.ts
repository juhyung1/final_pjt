import { onScopeDispose, readonly, ref } from 'vue'

// 상대 시각("5분 전")을 화면이 켜져 있는 동안 다시 계산하게 하는 지금 시각.
// 목록처럼 한 화면에 여러 개가 있어도 타이머는 하나만 두고, 쓰는 곳이 없으면 멈춘다.
// 가려진 탭에서는 브라우저가 타이머를 늦추므로 탭으로 돌아오면 바로 맞춘다.
export const NOW_TICK_MS = 30_000

const now = ref(new Date())
let users = 0
let timer: ReturnType<typeof setInterval> | undefined

const update = () => (now.value = new Date())
function onVisibility() {
  if (document.visibilityState === 'visible') update()
}

export function useNow() {
  if (users === 0) {
    update()
    timer = setInterval(update, NOW_TICK_MS)
    document.addEventListener('visibilitychange', onVisibility)
  }
  users += 1
  onScopeDispose(() => {
    users -= 1
    if (users > 0) return
    clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisibility)
  })
  return readonly(now)
}
