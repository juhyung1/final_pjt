import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { quadrantOf } from '@/api/analyses'
import { toApiError } from '@/api/http'
import { getSharedAnalysis, isStaleShared, sharedErrorView, sharedScoreKind } from '@/api/shares'
import type { SharedAnalysis, SharedErrorView } from '@/types/share'

/**
 * S-32 공유 결과 보기(공개). 링크(/shared/토큰)의 토큰으로 읽기 전용 결과를 불러온다.
 * 링크 주소가 검색에 잡히거나 다른 사이트로 새지 않게 이 화면에 있는 동안 robots=noindex, referrer=no-referrer 를 둔다.
 */
export function useSharedResult() {
  const route = useRoute()
  const loading = ref(true)
  const result = ref<SharedAnalysis | null>(null)
  const failure = ref<SharedErrorView | null>(null)
  const token = computed(() => (typeof route.params.token === 'string' ? route.params.token : ''))

  // 번호표: 토큰이 바뀌거나 화면을 떠난 뒤에 도착한 옛 응답은 버린다.
  let seq = 0
  async function load() {
    const mySeq = ++seq
    loading.value = true
    result.value = null
    failure.value = null
    try {
      const data = await getSharedAnalysis(token.value)
      if (mySeq === seq) result.value = data
    } catch (e) {
      if (mySeq === seq) failure.value = sharedErrorView(toApiError(e))
    } finally {
      if (mySeq === seq) loading.value = false
    }
  }

  const metaTags: HTMLMetaElement[] = []
  function setMeta(name: string, content: string) {
    const tag = document.createElement('meta')
    tag.name = name
    tag.content = content
    document.head.append(tag)
    metaTags.push(tag)
  }

  onMounted(() => {
    setMeta('robots', 'noindex')
    setMeta('referrer', 'no-referrer')
    load()
  })
  onBeforeUnmount(() => {
    seq++
    for (const tag of metaTags) tag.remove()
  })
  watch(token, load)

  const quadrant = computed(() => quadrantOf(result.value?.quadrant))
  const isHold = computed(() => sharedScoreKind(result.value) === 'hold')
  const isStale = computed(() => isStaleShared(result.value))

  return { loading, result, failure, quadrant, isHold, isStale, load }
}
