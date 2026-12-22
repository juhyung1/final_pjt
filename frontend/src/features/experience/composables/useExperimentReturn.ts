import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAfterRebuild } from '@/features/experiment/composables/useAfterRebuild'

/**
 * "이 실험을 경험으로 기록하기"로 온 뒤의 마무리. 경험을 저장하고 1분 체크아웃 모달이 열렸다가 닫히면(저장·건너뛰기 모두)
 * 회고 후 분석을 다시 만들고 전후 비교 화면으로 돌아간다. 다시 만들기가 실패해도 경험·체크아웃은 이미 저장돼 있으므로
 * 그대로 비교 화면으로 가고(?recompare=failed), 거기서 "새 기록 반영해 다시 비교"로 다시 시도한다.
 * 체크아웃 저장이 아직 진행 중이면(saving) 끝날 때까지 기다린 뒤에 다시 만든다. 새 체크아웃이 후 분석에서 빠지지 않게 하려는 것이다.
 * experimentId 가 없으면(일반 경험 작성) 아무것도 하지 않는다.
 */
export function useExperimentReturn(
  modalOpen: Ref<boolean>,
  experimentId: number | null,
  saving?: Ref<boolean>,
) {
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

  /** 저장 중이면 끝날 때까지 기다린다. 저장이 성공하든 실패하든 끝나면 풀린다. */
  function untilSaved(): Promise<void> {
    const flag = saving
    if (!flag || !flag.value) return Promise.resolve()
    return new Promise((resolve) => {
      const stop = watch(flag, (value) => {
        if (value) return
        stop()
        resolve()
      })
    })
  }

  async function finish(id: number) {
    if (done) return
    done = true
    returning.value = true
    await untilSaved()
    if (cancelled) return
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
