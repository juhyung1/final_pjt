import { useRouter, type RouteLocationRaw } from 'vue-router'

// 이미 불러오기를 시작한 화면 코드 로더. 같은 로더를 두 번 부르지 않는다.
const requested = new WeakSet<object>()

/**
 * 카드에 마우스를 올리거나 초점이 들어오면 그 카드가 여는 화면의 코드(lazy 컴포넌트)를 미리 받아 둔다.
 * 라우트의 `component: () => import(...)` 로더를 한 번 불러 둘 뿐이고, 데이터는 미리 받지 않는다.
 * 쓰는 법: `const { prefetch } = useRoutePrefetch()` → 카드에 `@mouseenter="prefetch(to)" @focusin="prefetch(to)"`.
 */
export function useRoutePrefetch() {
  const router = useRouter()

  function prefetch(to: RouteLocationRaw) {
    let matched
    try {
      matched = router.resolve(to).matched
    } catch {
      return
    }
    for (const record of matched) {
      for (const component of Object.values(record.components ?? {})) {
        // 로더는 화살표 함수다. 이미 불러온 뒤에는 라우터가 로더를 컴포넌트 객체로 바꿔 두므로 건너뛴다.
        if (typeof component !== 'function' || requested.has(component)) continue
        requested.add(component)
        void Promise.resolve((component as () => unknown)()).catch(() =>
          requested.delete(component),
        )
      }
    }
  }

  return { prefetch }
}
