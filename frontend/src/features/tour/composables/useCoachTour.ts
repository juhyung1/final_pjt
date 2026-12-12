import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  availableSteps,
  decideAutoStart,
  hasSeenTour,
  markTourSeen,
  nextPresentIndex,
  type TourStep,
} from '../tourLogic'
import { stepsForPage } from '../tourSteps'

function getStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

const RETRY_MS = 300
const MAX_TRIES = 10 // 화면 데이터가 늦게 오면 요소가 늦게 생긴다. 3초까지 기다린다.

/** 요소는 보이는 것만 센다(display:none·크기 0 은 건너뛴다). */
function isPresent(selector: string): boolean {
  const el = document.querySelector<HTMLElement>(selector)
  if (!el) return false
  const rect = el.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

/**
 * 코치마크 둘러보기 상태. 화면(라우트 이름)마다 처음 한 번만 자동으로 열고, 도움말 버튼으로 다시 열 수 있다.
 * 본 여부는 localStorage(fitroute:tour:v1:<화면>)에 둔다. 서버 컬럼은 없다.
 */
export function useCoachTour() {
  const route = useRoute()
  const storage = getStorage()
  const seenInSession = new Set<string>() // 저장소를 못 써도 이번 방문에서는 두 번 안 뜬다
  const active = ref(false)
  const steps = ref<TourStep[]>([])
  const index = ref(0)
  let timer: number | undefined

  const pageKey = computed(() => (typeof route.name === 'string' ? route.name : null))
  const hasTour = computed(() => !!pageKey.value && stepsForPage(pageKey.value).length > 0)
  const current = computed(() => steps.value[index.value] ?? null)
  const total = computed(() => steps.value.length)
  const isFirst = computed(() => index.value === 0)
  const isLast = computed(() => index.value >= steps.value.length - 1)

  function clearTimer() {
    if (timer !== undefined) window.clearTimeout(timer)
    timer = undefined
  }

  function finish() {
    const key = pageKey.value
    if (key) {
      seenInSession.add(key)
      markTourSeen(storage, key)
    }
    active.value = false
    clearTimer()
  }

  function open(key: string): boolean {
    const found = availableSteps(stepsForPage(key), isPresent)
    if (!found.length) return false
    steps.value = found
    index.value = 0
    active.value = true
    return true
  }

  /** 처음 방문이면 요소가 나타날 때까지 잠시 기다렸다가 연다. */
  function autoStart(key: string, tries = 0) {
    clearTimer()
    const all = stepsForPage(key)
    const decision = decideAutoStart({
      seen: seenInSession.has(key) || hasSeenTour(storage, key),
      tourActive: active.value,
      modalOpen: !!document.querySelector('[aria-modal="true"]'),
      availableCount: availableSteps(all, isPresent).length,
      totalCount: all.length,
      tries,
      maxTries: MAX_TRIES,
    })
    if (decision === 'open') open(key)
    // 늦게 생기는 요소는 최대 3초 기다린다. 대화상자가 열려 있는 동안은 횟수를 쓰지 않고 닫힐 때까지 기다린다.
    else if (decision === 'wait') {
      const nextTries = document.querySelector('[aria-modal="true"]') ? tries : tries + 1
      timer = window.setTimeout(() => autoStart(key, nextTries), RETRY_MS)
    }
  }

  /** 도움말 버튼: 본 여부와 상관없이 다시 연다. 본 여부는 바꾸지 않는다. */
  function replay() {
    clearTimer() // 자동 시작 재시도가 남아 있으면 진행 중인 둘러보기를 처음으로 되돌리므로 끈다
    if (pageKey.value) open(pageKey.value)
  }

  function next() {
    const to = nextPresentIndex(steps.value, index.value, 1, isPresent)
    if (to < 0) finish()
    else index.value = to
  }
  function prev() {
    const to = nextPresentIndex(steps.value, index.value, -1, isPresent)
    if (to >= 0) index.value = to
  }

  watch(
    pageKey,
    (key) => {
      active.value = false
      clearTimer()
      if (key) autoStart(key)
    },
    { immediate: true },
  )
  onBeforeUnmount(clearTimer)

  return {
    active,
    hasTour,
    current,
    index,
    total,
    isFirst,
    isLast,
    next,
    prev,
    skip: finish,
    replay,
  }
}
