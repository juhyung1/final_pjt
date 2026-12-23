import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { createScrap, getLivePosting, getPosting } from '@/api/postings'
import { createLiveScrap, deleteLiveScrap, deleteScrap } from '@/api/scraps'
import { useToast } from '@/features/notification/composables/useToast'
import { useAuthStore } from '@/stores/auth'
import { scrapSignal } from '../scrapSignal'
import type { ScrapTarget } from '../types/view'

/** 등록 공고(/scraps)와 실시간 공공기관 공고(/live-scraps)는 저장·취소 주소가 다르다. */
const API = {
  posted: { create: createScrap, remove: deleteScrap, find: getPosting },
  live: { create: createLiveScrap, remove: deleteLiveScrap, find: getLivePosting },
}

/**
 * 관심 공고 책갈피(12/22 QA). 누르면 바로 저장·취소하고 확인 창을 띄우지 않는다. 비회원은 로그인 화면으로 보낸다.
 * 책갈피는 누르는 즉시 바뀐다. 성공하면 책갈피로만 보이고(12/23 사용자 결정: 토스트 없음), 서버가 거절하면 되돌린 뒤 토스트로 알린다.
 * 처리 중에 또 누른 것은 무시한다.
 */
export function useScrapToggle(posting: () => ScrapTarget) {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const { showToast } = useToast()

  // 이 화면에서 바꾼 값. undefined 면 서버가 준 공고의 값을 따른다.
  const localScrapId = ref<number | null | undefined>(undefined)
  const pending = ref<boolean | null>(null)
  const scrapId = computed(() =>
    localScrapId.value !== undefined ? localScrapId.value : posting().scrapId,
  )
  const isSaved = computed(() => pending.value ?? scrapId.value !== null)

  // 다른 공고로 바뀌거나 서버 값이 달라지면 서버 값을 따른다(부모가 다시 그려지기만 한 때는 그대로 둔다).
  watch([() => posting().id, () => posting().scrapId], () => {
    localScrapId.value = undefined
  })
  // 같은 공고의 책갈피가 다른 곳에도 있으면 그 결과를 같이 반영한다.
  watch(scrapSignal, (signal) => {
    if (signal && signal.kind === posting().kind && signal.id === posting().id)
      localScrapId.value = signal.scrapId
  })

  /** 저장하고 새 관심 공고 id 를 돌려준다. */
  async function save(target: ScrapTarget): Promise<number | null> {
    const api = API[target.kind]
    try {
      return (await api.create(target.id)).id
    } catch (e) {
      // 다른 곳에서 이미 저장했다. 바로 취소할 수 있게 그 id 를 받아 온다.
      if (toApiError(e).status !== 409) throw e
      return (await api.find(target.id)).scrapId
    }
  }

  async function cancel(target: ScrapTarget, id: number): Promise<null> {
    try {
      await API[target.kind].remove(id)
    } catch (e) {
      // 다른 곳에서 이미 지웠으면(404) 취소된 것으로 본다.
      if (toApiError(e).status !== 404) throw e
    }
    return null
  }

  /** 저장·취소 한 번. 처리하는 동안 책갈피를 먼저 바꿔 두고, 실패하면 되돌린 뒤 알린다. */
  async function toggle() {
    if (!auth.isLoggedIn) {
      router.push({ path: '/login', query: { redirect: route.fullPath } })
      return
    }
    if (pending.value !== null) return
    const target = posting()
    const id = scrapId.value
    const saving = id === null
    pending.value = saving
    try {
      const result = id === null ? await save(target) : await cancel(target, id)
      if (posting().id === target.id) localScrapId.value = result
      scrapSignal.value = { ...target, scrapId: result }
    } catch (e) {
      showToast({
        title: saving ? '관심 공고로 저장하지 못했어요' : '관심 공고를 취소하지 못했어요',
        description: toApiError(e).message,
        placement: 'content',
      })
    } finally {
      pending.value = null
    }
  }

  return { isSaved, toggle }
}
