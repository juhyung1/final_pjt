import { computed, onScopeDispose, ref } from 'vue'

/** 메일 다시 보내기까지 남은 초. 0 이면 보낼 수 있다. */
export function useCooldown() {
  const seconds = ref(0)
  let timer: ReturnType<typeof setInterval> | undefined

  function stop() {
    clearInterval(timer)
    timer = undefined
  }

  function start(duration: number) {
    stop()
    seconds.value = Math.max(0, duration)
    timer = setInterval(() => {
      seconds.value = Math.max(0, seconds.value - 1)
      if (!seconds.value) stop()
    }, 1000)
  }

  function reset() {
    stop()
    seconds.value = 0
  }

  onScopeDispose(stop)

  return { seconds, isWaiting: computed(() => seconds.value > 0), start, reset }
}
