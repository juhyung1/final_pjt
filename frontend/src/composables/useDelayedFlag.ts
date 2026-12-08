import { onScopeDispose, ref, watch, type Ref } from 'vue'
import { delayedFlagPlan, LOADING_INDICATOR_DELAY } from '@/utils/delayedFlag'

/**
 * source 가 true 가 되고 delay(ms) 뒤에도 true 이면 true 가 되는 ref. source 가 false 가 되면 바로 false 로 돌아간다.
 * 버튼은 눌린 즉시 막되(중복 전송 방지) 스피너·문구는 요청이 길어질 때만 보여 주려는 용도다. 타이머는 정리한다.
 */
export function useDelayedFlag(
  source: () => boolean,
  delay: number = LOADING_INDICATOR_DELAY,
): Ref<boolean> {
  const flag = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined

  function clear() {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  watch(
    source,
    (now) => {
      clear()
      const plan = delayedFlagPlan(now, delay)
      flag.value = plan.value
      if (plan.wait !== null) {
        timer = setTimeout(() => {
          timer = undefined
          flag.value = true
        }, plan.wait)
      }
    },
    { immediate: true },
  )

  onScopeDispose(clear)
  return flag
}
