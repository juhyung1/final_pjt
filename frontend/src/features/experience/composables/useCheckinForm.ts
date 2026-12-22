import { ref, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import { createCheckin, updateCheckin } from '@/api/checkins'
import { listJobRoles } from '@/api/jobRoles'
import type { Checkin, CheckinReason, CheckinScore, JobRoleOption } from '@/types/experience'

interface CheckinFormSource {
  experienceId: number | string
  doneDate: string
  checkin: Checkin | null
  /** 새 체크아웃일 때 관련 직무에 미리 고를 직무 id(실험에서 온 기록). 수정이면 체크아웃의 값이 먼저다 */
  defaultJobRoleId?: number | null
}

/**
 * 1분 체크아웃 모달(S-09)의 입력값과 저장. 모달이 열릴 때마다 checkin(수정 대상)이나 빈 값으로 채우고
 * 직무 목록을 다시 불러온다. 점수를 안 고르면 null, 어려웠던 이유는 비면 null 로 저장한다.
 */
export function useCheckinForm(
  open: Ref<boolean>,
  source: () => CheckinFormSource,
  onSaved: (createdId?: number) => void,
) {
  const roles = ref<JobRoleOption[]>([])
  const reason = ref<CheckinReason | null>(null)
  const jobRoleId = ref<number | ''>('')
  const immersion = ref<CheckinScore | null>(null)
  const retryIntent = ref<CheckinScore | null>(null)
  const difficulty = ref('')
  const error = ref('')
  const rolesError = ref('')
  // 직무 목록을 읽는 동안은 미리 고른 직무가 목록에 없어서 선택 칸이 빈 채로 보인다. 모달이 이 값으로 "불러오는 중…"을 보인다.
  const rolesLoading = ref(false)
  const saving = ref(false)

  async function loadRoles() {
    rolesError.value = ''
    rolesLoading.value = true
    try {
      roles.value = await listJobRoles()
    } catch {
      rolesError.value = '직무 목록을 불러오지 못했어요.'
      // 새 체크아웃에 미리 고른 직무는 목록이 없으면 화면에 안 보이는 채로 저장되므로 비운다. 수정 중인 체크아웃의 값은 그대로 둔다.
      if (!source().checkin) jobRoleId.value = ''
    } finally {
      rolesLoading.value = false
    }
  }

  watch(
    open,
    (value) => {
      if (!value) return
      const { checkin, defaultJobRoleId } = source()
      reason.value = checkin?.reason ?? null
      jobRoleId.value = checkin ? (checkin.jobRoleId ?? '') : (defaultJobRoleId ?? '')
      immersion.value = checkin?.immersion ?? null
      retryIntent.value = checkin?.retryIntent ?? null
      difficulty.value = checkin?.difficulty ?? ''
      error.value = ''
      loadRoles()
    },
    { immediate: true },
  )

  async function save() {
    if (saving.value) return
    if (!reason.value) {
      error.value = '하게 된 계기를 골라 주세요.'
      return
    }
    saving.value = true
    error.value = ''
    const { experienceId, doneDate, checkin } = source()
    const payload = {
      experienceId: Number(experienceId),
      doneDate: checkin?.doneDate ?? doneDate,
      reason: reason.value,
      jobRoleId: jobRoleId.value === '' ? null : Number(jobRoleId.value),
      immersion: immersion.value,
      retryIntent: retryIntent.value,
      difficulty: difficulty.value.trim() || null,
    }
    try {
      let createdId: number | undefined
      if (checkin) await updateCheckin(checkin.id, payload)
      else createdId = (await createCheckin(payload)).id
      open.value = false
      onSaved(createdId)
    } catch (e) {
      error.value = toApiError(e).message
    } finally {
      saving.value = false
    }
  }

  return {
    roles,
    reason,
    jobRoleId,
    immersion,
    retryIntent,
    difficulty,
    error,
    rolesError,
    rolesLoading,
    saving,
    loadRoles,
    save,
  }
}
