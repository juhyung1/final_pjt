import { ref, watch, type Ref } from 'vue'
import { useRoute } from 'vue-router'

/**
 * 펼침·접힘 같은 켜고 끄는 값을 sessionStorage 에 기억하는 ref. 같은 화면(경로)과 이름(name)마다 따로 기억해서
 * 상세로 갔다가 뒤로 와도 펼쳐 둔 상태가 그대로다. 탭을 닫으면 사라진다. storage 를 못 쓰면 기억 없이 동작한다.
 */
export function useRememberedFlag(name: string, initial = false): Ref<boolean> {
  const route = useRoute()
  const storageKey = `flag:${route.path}:${name}`
  let start = initial
  try {
    const saved = sessionStorage.getItem(storageKey)
    if (saved !== null) start = saved === '1'
  } catch {
    // 못 읽으면 기본값으로 시작한다
  }
  const flag = ref(start)
  watch(flag, (value) => {
    try {
      if (value === initial) sessionStorage.removeItem(storageKey)
      else sessionStorage.setItem(storageKey, value ? '1' : '0')
    } catch {
      // 저장하지 못해도 화면은 그대로 동작한다
    }
  })
  return flag
}
