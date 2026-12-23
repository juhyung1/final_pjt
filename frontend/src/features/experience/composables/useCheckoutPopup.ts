import { onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useExperimentReturn } from './useExperimentReturn'

interface SavedRecord {
  id: number
  doneDate: string
  jobRoleId: number | null
  /** 저장 뒤 비교 화면으로 돌아갈 실험. 실험에서 온 기록이 아니면 null */
  experimentId: number | null
}

/**
 * 새 경험을 저장한 뒤 뜨는 1분 체크아웃 팝업. 경험은 이미 저장됐으므로 팝업을 닫아도(나중에 하기) 그 기록의 상세로 간다.
 * 체크아웃까지 남겼고 실험에서 온 기록이면 다시 분석한 뒤 비교 화면으로 간다.
 */
export function useCheckoutPopup() {
  const router = useRouter()
  const experimentReturn = useExperimentReturn()
  const open = ref(false)
  const saved = ref<SavedRecord | null>(null)
  let hasCheckin = false
  let left = false
  onBeforeUnmount(() => {
    left = true
  })

  function show(record: SavedRecord) {
    saved.value = record
    hasCheckin = false
    open.value = true
  }

  /** 다른 기록 화면으로 바뀌면 이동 없이 거둔다 */
  function reset() {
    saved.value = null
    open.value = false
  }

  function onSaved() {
    hasCheckin = true
  }

  // 저장과 닫기가 모두 여기로 모인다. onSaved 가 먼저 기록된 다음(watch 는 한 박자 늦게 돈다) 갈 곳을 정한다
  watch(open, async (isOpen) => {
    const record = saved.value
    if (isOpen || record === null || left) return
    if (hasCheckin && record.experimentId !== null)
      await experimentReturn.finish(record.experimentId)
    else await router.replace({ name: 'ExperienceDetail', params: { id: record.id } })
  })

  return { open, saved, returning: experimentReturn.returning, show, reset, onSaved }
}
