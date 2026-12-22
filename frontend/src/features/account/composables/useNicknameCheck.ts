import { computed, ref, watch } from 'vue'

/**
 * 가입 화면의 닉네임 중복 확인: 칸을 벗어날 때 확인한다. 값을 고치면 앞 결과를 지우고, 늦게 온 예전 응답은 버린다.
 * 확인에 실패하면 아무것도 보이지 않는다. 가입을 막지 않고 최종 확인은 가입 요청이 한다.
 */
export function useNicknameCheck(
  nickname: () => string,
  request: (value: string) => Promise<boolean>,
) {
  const checked = ref<{ value: string; available: boolean } | null>(null)
  const current = computed(() => nickname().trim())

  watch(current, () => {
    checked.value = null
  })

  async function check() {
    const value = current.value
    if (!value || checked.value?.value === value) return
    try {
      const available = await request(value)
      if (current.value === value) checked.value = { value, available }
    } catch {
      // 조용히 넘어간다
    }
  }

  const available = computed(() =>
    checked.value?.value === current.value ? checked.value.available : null,
  )

  return { available, check }
}
