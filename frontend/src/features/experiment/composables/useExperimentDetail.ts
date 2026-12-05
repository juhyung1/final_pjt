import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  changeExperimentStatus,
  deleteExperiment,
  getExperiment,
  STOP_REASON_MAX,
} from '@/api/experiments'
import type { ApiError } from '@/types/api'
import type { Experiment } from '@/types/experiment'

// 상태 변경·삭제가 실패했을 때 화면 위에 보여 주는 문구(문의 번호 포함).
function messageOf(err: ApiError): string {
  return err.requestId ? `${err.message} (문의 번호 ${err.requestId})` : err.message
}

/**
 * S-14 실험 상세의 데이터와 동작: 읽기, 시작, 중단, 수정 후 갱신, 삭제.
 * 완료(COMPLETED)는 회고 저장(S-15)이 만들므로 여기서는 상태 변경을 보내지 않는다.
 * 오래된 응답이 새 응답을 덮지 않도록 요청마다 번호를 붙이고, 실험이 바뀌면 열려 있던 창을 닫는다.
 */
export function useExperimentDetail() {
  const route = useRoute()
  const router = useRouter()

  const id = computed(() => String(route.params.id))
  const experiment = ref<Experiment | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)
  const actionError = ref('')

  const confirmOpen = ref(false)
  const stopOpen = ref(false)
  const editOpen = ref(false)

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    // 다른 실험으로 바뀌면 이전 실험과 열려 있던 창을 바로 지운다. 화면과 대상이 어긋나지 않게 한다.
    if (experiment.value && String(experiment.value.id) !== id.value) {
      experiment.value = null
      confirmOpen.value = false
      stopOpen.value = false
      editOpen.value = false
    }
    try {
      const data = await getExperiment(id.value)
      if (seq !== requestSeq) return
      experiment.value = data
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      experiment.value = null
      error.value = err
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    id,
    () => {
      actionError.value = ''
      if (route.name === 'ExperimentDetail') load()
    },
    { immediate: true },
  )

  // 계획 수정은 시작 전(계획 상태)에서만 한다. 가능한 상태가 명세에 없어 정한 임시 규칙이다.
  const editable = computed(() => experiment.value?.status === 'PLANNED')

  // 상태가 바뀌는 요청이 409(이미 다른 상태)이면 문구를 보여 주고 최신 상태를 다시 불러온다.
  async function handleActionError(e: unknown): Promise<boolean> {
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return false
    }
    if (err.status === 404) {
      error.value = err
      experiment.value = null
      return false
    }
    actionError.value = messageOf(err)
    if (err.status === 409) await load()
    return true
  }

  // --- 시작하기 ---
  const starting = ref(false)

  async function start() {
    if (starting.value || !experiment.value) return
    starting.value = true
    actionError.value = ''
    const targetId = experiment.value.id
    try {
      const next = await changeExperimentStatus(targetId, 'IN_PROGRESS')
      if (experiment.value?.id === targetId) experiment.value = next
    } catch (e) {
      await handleActionError(e)
    } finally {
      starting.value = false
    }
  }

  // --- 중단하기 ---
  const stopping = ref(false)
  const stopError = ref('')

  function askStop() {
    stopError.value = ''
    stopOpen.value = true
  }

  async function stop(reason: string) {
    if (stopping.value || !experiment.value) return
    if (reason.length > STOP_REASON_MAX) {
      stopError.value = `사유는 ${STOP_REASON_MAX}자까지 적을 수 있어요.`
      return
    }
    stopping.value = true
    stopError.value = ''
    const targetId = experiment.value.id
    try {
      const next = await changeExperimentStatus(targetId, 'STOPPED', reason.trim())
      stopOpen.value = false
      if (experiment.value?.id === targetId) experiment.value = next
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 400) {
        stopError.value = err.fieldErrors[0]?.reason ?? err.message
      } else {
        stopOpen.value = false
        await handleActionError(e)
      }
    } finally {
      stopping.value = false
    }
  }

  // --- 수정 ---
  function onEdited(next: Experiment) {
    experiment.value = next
  }

  // 수정 창에서 409·404 가 나면 최신 상태로 다시 불러온다.
  async function onEditConflict() {
    editOpen.value = false
    await load()
  }

  // --- 삭제 ---
  const deleting = ref(false)
  const deleteError = ref('')

  function askDelete() {
    deleteError.value = ''
    confirmOpen.value = true
  }

  async function remove() {
    if (deleting.value || !experiment.value) return
    deleting.value = true
    deleteError.value = ''
    try {
      await deleteExperiment(experiment.value.id)
      await router.replace({ name: 'ExperimentList' })
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 404) {
        // 이미 지워졌다. 목적은 이룬 셈이라 목록으로 간다.
        await router.replace({ name: 'ExperimentList' })
      } else if (err.status === 403) {
        router.push('/')
      } else {
        deleteError.value = messageOf(err)
      }
    } finally {
      deleting.value = false
    }
  }

  return {
    id,
    experiment,
    loading,
    error,
    actionError,
    editable,
    confirmOpen,
    stopOpen,
    editOpen,
    starting,
    stopping,
    stopError,
    deleting,
    deleteError,
    load,
    start,
    askStop,
    stop,
    onEdited,
    onEditConflict,
    askDelete,
    remove,
  }
}
