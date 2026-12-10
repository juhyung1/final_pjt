import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAfterRebuild } from '@/features/experiment/composables/useAfterRebuild'

/**
 * "이 실험을 경험으로 기록하기"로 온 뒤의 마무리. 경험을 저장하고 1분 체크인 모달이 열렸다가 닫히면(저장·건너뛰기 모두)
 * 회고 후 분석을 다시 만들고 전후 비교 화면으로 돌아간다. 다시 만들기가 실패해도 경험·체크인은 이미 저장돼 있으므로
 * 그대로 비교 화면으로 가고(?recompare=failed), 거기서 "새 기록 반영해 다시 비교"로 다시 시도한다.
 * experimentId 가 없으면(일반 경험 작성) 아무것도 하지 않는다.
 */
export function useExperimentReturn(modalOpen: Ref<boolean>, experimentId: number | null) {
  const router = useRouter()
  const { rebuild } = useAfterRebuild()
  const returning = ref(false)
  let wasOpened = false
  let done = false
  let cancelled = false

  // 사용자가 이 화면을 떠나면(다른 메뉴로 이동) 요청이 늦게 끝나도 비교 화면으로 끌고 가지 않는다
  onBeforeUnmount(() => {
    cancelled = true
  })

  async function finish(id: number) {
    if (done) return
    done = true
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

  if (experimentId !== null) {
    watch(modalOpen, (open) => {
      if (open) wasOpened = true
      else if (wasOpened) void finish(experimentId)
    })
  }

  return { returning }
}
