import { onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAfterRebuild } from '@/features/experiment/composables/useAfterRebuild'

/**
 * "이 실험을 경험으로 기록하기"로 온 기록의 마무리. 작성 화면이 경험과 체크아웃을 모두 저장한 뒤 finish 를 부르면
 * 회고 후 분석을 다시 만들고 ExperimentCompare 로 돌아간다. 다시 만들기가 실패하면 ?recompare=failed 를 붙여
 * 비교 화면의 "새 기록 반영해 다시 비교"로 다시 시도하게 한다.
 */
export function useExperimentReturn() {
  const router = useRouter()
  const { rebuild } = useAfterRebuild()
  const returning = ref(false)
  let cancelled = false

  // 사용자가 이 화면을 떠나면(다른 메뉴로 이동) 요청이 늦게 끝나도 비교 화면으로 끌고 가지 않는다
  onBeforeUnmount(() => {
    cancelled = true
  })

  async function finish(id: number) {
    if (cancelled) return
    returning.value = true
    const ok = await rebuild(id)
    if (cancelled) return
    await router.replace({
      name: 'ExperimentCompare',
      params: { id },
      query: ok ? {} : { recompare: 'failed' },
    })
    returning.value = false
  }

  return { returning, finish }
}
