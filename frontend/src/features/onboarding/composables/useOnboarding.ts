import { computed, ref } from 'vue'
import { ONBOARDING_STEPS } from '../steps'

// 확인 필요(Figma 컴포넌트 설명): "본 여부 저장 위치(users 컬럼 vs localStorage)". 백엔드 컬럼이 없어 브라우저 저장소를 쓴다.
// 그래서 같은 계정으로 다른 브라우저에서 들어오면 한 번 더 보인다. 저장소를 못 쓰는 환경에서는 이번 방문에서만 한 번 보인다.
const KEY_PREFIX = 'fitroute:onboarding-seen:'

function readSeen(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function writeSeen(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    // 저장소를 쓸 수 없으면 이번 방문에서만 닫힌 채로 둔다.
  }
}

/** 온보딩(화면 번호 없는 모달). 로그인한 회원이 처음 홈에 오면 열리고, 건너뛰기·마지막 단계를 누르면 다시 열리지 않는다. */
export function useOnboarding(userKey: () => string | number | null) {
  const step = ref(0)
  const dismissed = ref(false)
  const total = ONBOARDING_STEPS.length

  const key = computed(() => `${KEY_PREFIX}${userKey() ?? 'guest'}`)
  const open = computed(() => userKey() !== null && !dismissed.value && !readSeen(key.value))
  const current = computed(() => ONBOARDING_STEPS[step.value] ?? ONBOARDING_STEPS[0])
  const isFirst = computed(() => step.value === 0)
  const isLast = computed(() => step.value === total - 1)

  function next() {
    if (!isLast.value) step.value += 1
  }
  function prev() {
    if (!isFirst.value) step.value -= 1
  }
  function close() {
    writeSeen(key.value)
    dismissed.value = true
  }

  return { open, step, total, current, isFirst, isLast, next, prev, close }
}
