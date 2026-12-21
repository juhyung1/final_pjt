import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import {
  availableSteps,
  decideAutoStart,
  hasSeenTour,
  isOnboardingSeen,
  markTourSeen,
  nextPresentIndex,
  onboardingCacheKey,
  TOUR_REPLAY_QUERY,
  TOUR_REPLAY_VALUE,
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
 * 온보딩(홈 둘러보기) 상태. 홈에서, 계정에 "봤음"이 없는 회원에게만 한 번 자동으로 열고, 도움말 버튼·다시 보기로 다시 열 수 있다.
 * 본 여부의 기준은 계정(users.onboarding_seen_at, 로그인 응답의 onboardingSeen)이고, localStorage 는 빠른 캐시일 뿐이다.
 * 끝내기·건너뛰기를 하면 PUT /users/me/onboarding 으로 계정에 남긴다. 다시 보기·도움말은 본 여부를 바꾸지 않는다.
 */
export function useCoachTour() {
  const route = useRoute()
  const auth = useAuthStore()
  const router = useRouter()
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

  /** 이 회원의 본 여부 캐시 키. 계정마다 따로다. */
  const cacheKey = computed(() => (auth.user ? onboardingCacheKey(auth.user.id) : null))

  function finish() {
    const key = cacheKey.value
    if (key) {
      seenInSession.add(key)
      markTourSeen(storage, key)
    }
    active.value = false
    clearTimer()
    void auth.markOnboardingSeen()
  }

  function open(key: string): boolean {
    const found = availableSteps(stepsForPage(key), isPresent)
    if (!found.length) return false
    steps.value = found
    index.value = 0
    active.value = true
    return true
  }

  /** 처음 방문이면 요소가 나타날 때까지 잠시 기다렸다가 연다. force(다시 보기)는 본 여부를 무시한다. */
  function autoStart(key: string, tries = 0, force = false) {
    clearTimer()
    const all = stepsForPage(key)
    const cache = cacheKey.value
    const decision = decideAutoStart({
      seen: isOnboardingSeen({
        serverSeen: auth.user?.onboardingSeen,
        cachedSeen: !!cache && (seenInSession.has(cache) || hasSeenTour(storage, cache)),
        force,
      }),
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
      timer = window.setTimeout(() => autoStart(key, nextTries, force), RETRY_MS)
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

  // 화면이 바뀌면 그 화면의 안내를 처음 한 번 연다. 마이페이지 "온보딩 다시 보기"(?tour=replay)로 오면 본 여부와 상관없이 열고
  // 쿼리는 지운다. 쿼리만 지워진 변화(같은 화면)는 무시해 열린 안내를 닫지 않는다.
  watch(
    () => [pageKey.value, route.query[TOUR_REPLAY_QUERY]] as const,
    ([key, replayQuery], previous) => {
      const isReplay = replayQuery === TOUR_REPLAY_VALUE
      if (previous && key === previous[0] && !isReplay) return
      active.value = false
      clearTimer()
      if (!key) return
      if (isReplay) {
        const query = { ...route.query }
        delete query[TOUR_REPLAY_QUERY]
        void router.replace({ query })
      }
      autoStart(key, 0, isReplay)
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
