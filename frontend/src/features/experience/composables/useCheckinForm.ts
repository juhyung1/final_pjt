import { ref, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import { createCheckin, updateCheckin } from '@/api/checkins'
import { seoulToday } from '@/api/challengeStreak'
import type { Checkin } from '@/types/experience'
import {
  checkinValuesFrom,
  emptyCheckinValues,
  splitCheckinFieldErrors,
  toCheckinPayload,
  validateCheckin,
} from '@/utils/checkinRules'
import type { CheckinErrorMap, CheckinFormValues } from '../types/form'
import { useJobRoleOptions } from './useJobRoleOptions'

interface CheckinFormSource {
  experienceId: number | string
  checkin: Checkin | null
  /** 새 체크아웃의 날짜. 없으면 오늘 */
  doneDate?: string
  /** 새 체크아웃에 미리 골라 둘 관련 직무(실험에서 온 기록) */
  jobRoleId?: number | null
}

/**
 * 1분 체크아웃 모달(S-09)의 입력값과 저장. 모달이 열릴 때마다 checkin(수정 대상)이나 빈 값으로 채우고
 * 직무 목록을 다시 불러온다. 새 체크아웃의 날짜는 오늘(서울)이고, 경험을 저장한 직후에는 받은 doneDate(경험 시작일)다. 수정은 원래 날짜를 지킨다.
 * onInvalid 는 첫 오류 칸으로 포커스를 옮기는 일을 모달에 맡긴다.
 */
export function useCheckinForm(
  open: Ref<boolean>,
  source: () => CheckinFormSource,
  onSaved: (createdId?: number) => void,
  onInvalid: () => void,
) {
  const values = ref<CheckinFormValues>(emptyCheckinValues())
  const errors = ref<CheckinErrorMap>({})
  const error = ref('')
  const saving = ref(false)
  const jobRoles = useJobRoleOptions()

  watch(
    open,
    (value) => {
      if (!value) return
      const { checkin, jobRoleId } = source()
      values.value = checkin
        ? checkinValuesFrom(checkin)
        : { ...emptyCheckinValues(), jobRole: jobRoleId ?? '' }
      errors.value = {}
      error.value = ''
      jobRoles.loadRoles()
    },
    { immediate: true },
  )

  // 직무 목록을 못 읽으면 미리 고른 직무가 화면에 안 보이는 채로 저장되므로 비운다
  watch(jobRoles.rolesError, (message) => {
    const id = values.value.jobRole
    if (message === '' || typeof id !== 'number' || source().checkin) return
    if (!jobRoles.roles.value.some((role) => role.id === id)) values.value.jobRole = ''
  })

  function clearError(field: keyof CheckinErrorMap) {
    if (errors.value[field]) errors.value = { ...errors.value, [field]: '' }
  }

  async function save() {
    if (saving.value) return
    error.value = ''
    errors.value = validateCheckin(values.value)
    if (Object.keys(errors.value).length) {
      onInvalid()
      return
    }
    saving.value = true
    const { experienceId, checkin, doneDate } = source()
    const payload = toCheckinPayload(
      values.value,
      Number(experienceId),
      checkin?.doneDate ?? doneDate ?? seoulToday(),
    )
    try {
      let createdId: number | undefined
      if (checkin) await updateCheckin(checkin.id, payload)
      else createdId = (await createCheckin(payload)).id
      open.value = false
      onSaved(createdId)
    } catch (e) {
      const err = toApiError(e)
      const { errors: byField, loose } = splitCheckinFieldErrors(err.fieldErrors)
      errors.value = byField
      const requestId = err.requestId ? `(문의 번호 ${err.requestId})` : ''
      error.value = [err.message, ...loose, requestId].filter(Boolean).join(' ')
      onInvalid()
    } finally {
      saving.value = false
    }
  }

  return { values, errors, error, saving, ...jobRoles, clearError, save }
}
