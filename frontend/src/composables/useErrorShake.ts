import { nextTick, ref, watch } from 'vue'

/**
 * 입력칸 오류 문구가 새로 생기거나 바뀔 때 한 번 좌우로 흔든다(animate-shake 클래스를 잠깐 붙인다).
 * 요소를 key 로 다시 만들면 입력 중인 포커스가 사라지므로, 클래스만 껐다 켠다.
 */
export function useErrorShake(error: () => string | undefined) {
  const isShaking = ref(false)

  watch(error, async (now, before) => {
    if (!now || now === before) return
    isShaking.value = false
    await nextTick()
    isShaking.value = true
  })

  function onShakeEnd() {
    isShaking.value = false
  }

  return { isShaking, onShakeEnd }
}
