import { onScopeDispose, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { queryRaw, withQueryValue } from '@/utils/queryState'

interface Options<T> {
  /** 기본값. 이 값이면 주소에서 key 를 지운다 */
  fallback: T
  /** 주소의 문자열 → 값(잘못된 값은 fallback 으로) */
  parse: (raw: string) => T
  serialize: (value: T) => string
  /** 값이 바뀔 때 주소를 고치기까지 기다리는 시간(ms). 검색어처럼 타이핑하는 값에 쓴다(300 정도). 기본은 바로. */
  debounce?: number
  /** 이 값이 바뀌면 함께 지울 쿼리 키(보통 ['page']) */
  resetKeys?: readonly string[]
}

/**
 * 쿼리 하나(?key=)와 이어진 ref. 값은 바로 읽고 쓸 수 있고(주소 갱신을 기다리지 않는다), 바뀌면 router.replace 로 주소에 반영한다
 * (기록을 쌓지 않는다). 기본값은 주소에서 지운다. 뒤로·앞으로 가기나 링크로 주소가 바뀌면 값이 따라 바뀐다.
 * 다른 쿼리는 그대로 둔다. 같은 화면 안의 쿼리 변경은 스크롤을 유지한다(router/scrollBehavior.ts).
 */
export function useQueryState<T>(key: string, options: Options<T>): Ref<T> {
  const { fallback, parse, serialize, debounce = 0, resetKeys = [] } = options
  const route = useRoute()
  const router = useRouter()
  const fallbackText = serialize(fallback)

  const state = ref(parse(queryRaw(route.query[key]))) as Ref<T>
  // 우리가 쓴 값이 주소에 반영되어 돌아오는 것은 외부 변경이 아니다
  let lastWritten = serialize(state.value)
  let timer: ReturnType<typeof setTimeout> | undefined

  function write(value: T) {
    const text = serialize(value)
    lastWritten = text
    if (text === (queryRaw(route.query[key]) || fallbackText)) return
    void router.replace({
      query: withQueryValue(route.query, key, text, fallbackText, resetKeys),
    })
  }

  watch(state, (value) => {
    clearTimeout(timer)
    if (debounce > 0) timer = setTimeout(() => write(value), debounce)
    else write(value)
  })

  watch(
    () => queryRaw(route.query[key]),
    (raw) => {
      const next = parse(raw)
      const text = serialize(next)
      if (text === lastWritten || text === serialize(state.value)) return
      clearTimeout(timer)
      lastWritten = text
      state.value = next
    },
  )

  onScopeDispose(() => clearTimeout(timer))
  return state
}
