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
}

/**
 * 1분 체크아웃 모달(S-09)의 입력값과 저장. 모달이 열릴 때마다 checkin(수정 대상)이나 빈 값으로 채우고
 * 직무 목록을 다시 불러온다. 새 체크아웃의 날짜는 오늘(서울), 수정은 원래 날짜를 지킨다.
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
      const { checkin } = source()
      values.value = checkin ? checkinValuesFrom(checkin) : emptyCheckinValues()
      errors.value = {}
      error.value = ''
      jobRoles.loadRoles()
    },
    { immediate: true },
  )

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
    const { experienceId, checkin } = source()
    const payload = toCheckinPayload(
      values.value,
      Number(experienceId),
      checkin?.doneDate ?? seoulToday(),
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
      error.value = [err.message, ...loose].join(' ')
      onInvalid()
    } finally {
      saving.value = false
    }
  }

  return { values, errors, error, saving, ...jobRoles, clearError, save }
}
