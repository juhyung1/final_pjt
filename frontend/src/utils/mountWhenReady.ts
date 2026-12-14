// 앱 마운트 시점 결정. 첫 이동(가드·세션 확인)이 끝나면 바로, 너무 오래 걸리면 제한 시간 뒤에 마운트한다.
// 마운트 전에는 index.html 의 정적 로딩 안내가 #app 안에 보이고, Vue 가 마운트하면 그 안내를 대체한다.
export const MOUNT_FALLBACK_MS = 3000

/**
 * ready(첫 이동)가 성공·실패로 끝나거나 timeoutMs 가 지나면 mount 를 정확히 한 번만 부른다.
 * 가드가 멈춰 있어도 공용 레이아웃(헤더·푸터)은 뜨고, 이동이 끝나면 RouterView 가 채워진다.
 */
export function mountWhenReady(
  ready: Promise<unknown>,
  mount: () => void,
  timeoutMs: number = MOUNT_FALLBACK_MS,
): void {
  let mounted = false
  const once = () => {
    if (mounted) return
    mounted = true
    clearTimeout(timer)
    mount()
  }
  const timer = setTimeout(once, timeoutMs)
  ready.then(once, once)
}
