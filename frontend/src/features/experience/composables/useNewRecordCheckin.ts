import { onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { createCheckin } from '@/api/checkins'
import { createExperience, updateExperience } from '@/api/experiences'
import type { ExperiencePayload } from '@/types/experience'
import {
  emptyCheckinValues,
  restoreCheckinValues,
  splitCheckinFieldErrors,
  toCheckinPayload,
  validateCheckin,
} from '@/utils/checkinRules'
import type { CheckinErrorMap, CheckinFormValues } from '../types/form'
import { useExperimentReturn } from './useExperimentReturn'
import { useJobRoleOptions } from './useJobRoleOptions'

const SAVE_FAILED = '기록은 저장했어요. 체크아웃을 저장하지 못했어요. 다시 저장해 주세요.'

export type NewRecordCheckin = ReturnType<typeof useNewRecordCheckin>

/**
 * 새 경험 기록 작성 화면의 체크아웃 칸과 저장 순서(경험 → 체크아웃).
 * 체크아웃만 실패하면 저장한 경험 id(savedId)를 들고 있다가, 다시 저장할 때 경험을 새로 만들지 않는다.
 */
export function useNewRecordCheckin() {
  const router = useRouter()
  const values = reactive<CheckinFormValues>(emptyCheckinValues())
  const errors = ref<CheckinErrorMap>({})
  const savedId = ref<number | null>(null)
  const failure = ref('')
  const failureDetail = ref('')
  const jobRoles = useJobRoleOptions()
  const experimentReturn = useExperimentReturn()

  let savedPayload = ''
  let generation = 0 // 폼을 비운 뒤에 늦게 온 저장 응답이 새 폼에 섞이지 않게 한다
  let left = false
  onBeforeUnmount(() => {
    left = true
  })

  // 직무 목록이 없으면 미리 고른 실험 직무가 화면에 안 보이는 채로 저장되므로 비운다
  watch(
    () => {
      const id = values.jobRole
      if (jobRoles.rolesError.value === '' || typeof id !== 'number') return false
      return !jobRoles.roles.value.some((role) => role.id === id)
    },
    (isHidden) => {
      if (isHidden) values.jobRole = ''
    },
  )

  function reset() {
    generation += 1
    Object.assign(values, emptyCheckinValues())
    errors.value = {}
    savedId.value = null
    savedPayload = ''
    failure.value = ''
    failureDetail.value = ''
  }

  function restore(saved?: Partial<CheckinFormValues>) {
    Object.assign(values, restoreCheckinValues(saved))
  }

  /** 관련 직무 기본값은 실험의 직무다. 사용자가 이미 고른 값은 덮어쓰지 않는다. */
  function fillExperimentJob(jobRoleId: number | null) {
    if (jobRoleId !== null && values.jobRole === '') values.jobRole = jobRoleId
  }

  function clearError(field: keyof CheckinErrorMap) {
    if (errors.value[field]) errors.value = { ...errors.value, [field]: '' }
  }

  function validate(): boolean {
    errors.value = validateCheckin(values)
    return Object.keys(errors.value).length === 0
  }

  /** 처음이면 만들고, 이미 만든 기록은 내용이 바뀐 때에만 고친다. 경험 저장 실패는 그대로 던진다. */
  async function saveExperience(payload: ExperiencePayload): Promise<number> {
    const current = generation
    const serialized = JSON.stringify(payload)
    failure.value = ''
    failureDetail.value = ''
    let id = savedId.value
    try {
      if (id === null) id = (await createExperience(payload)).id
      else if (serialized !== savedPayload) await updateExperience(id, payload)
    } catch (e) {
      // 그 사이 다른 곳에서 지운 기록이면 다음 저장에서 새로 만든다
      if (current === generation && toApiError(e).status === 404) savedId.value = null
      throw e
    }
    if (current === generation) {
      savedId.value = id
      savedPayload = serialized
    }
    return id
  }

  /** 경험 칸이 서버에 저장한 내용과 같은지. 체크아웃만 실패한 뒤 더 고쳤으면 false 다. */
  const isSameAsSaved = (payload: ExperiencePayload) =>
    savedId.value !== null && JSON.stringify(payload) === savedPayload

  /** @returns 성공했으면 true. 실패하면 안내 문구와 칸별 오류를 남긴다. */
  async function saveCheckin(
    snapshot: CheckinFormValues,
    experienceId: number,
    doneDate: string,
  ): Promise<boolean> {
    const current = generation
    try {
      await createCheckin(toCheckinPayload(snapshot, experienceId, doneDate))
      return true
    } catch (e) {
      if (current !== generation) return false
      const err = toApiError(e)
      const { errors: byField, loose } = splitCheckinFieldErrors(err.fieldErrors)
      errors.value = byField
      failure.value = SAVE_FAILED
      const requestId = err.requestId ? `(문의 번호 ${err.requestId})` : ''
      failureDetail.value = [err.message, ...loose, requestId].filter(Boolean).join(' ')
      return false
    }
  }

  /** 둘 다 저장한 뒤의 이동. 실험에서 온 기록은 다시 분석하고 비교 화면으로, 아니면 기록 상세로 간다. */
  async function leaveAfterSave(id: number, experimentId: number | null) {
    if (left) return
    if (experimentId !== null) await experimentReturn.finish(experimentId)
    else await router.replace({ name: 'ExperienceDetail', params: { id } })
  }

  return {
    values,
    errors,
    savedId,
    failure,
    failureDetail,
    returning: experimentReturn.returning,
    ...jobRoles,
    reset,
    restore,
    fillExperimentJob,
    clearError,
    validate,
    saveExperience,
    isSameAsSaved,
    saveCheckin,
    leaveAfterSave,
  }
}
