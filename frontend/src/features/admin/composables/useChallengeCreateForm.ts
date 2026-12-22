import { reactive, ref, watch } from 'vue'
import { createChallenge } from '@/api/challenges'
import { toApiError } from '@/api/http'
import { useChallengeImage } from '@/features/admin/composables/useChallengeImage'
import { changedFields, refreshShownErrors } from '@/utils/fieldValidation'
import type { ChallengeForm, ImageDraftRequest } from '@/types/challenge'

type FormField =
  'title' | 'description' | 'jobRoleId' | 'startDate' | 'endDate' | 'targetCount' | 'image'

// 서버 오류 코드 → 오류를 보여 줄 입력칸
const FIELD_OF_CODE: Record<string, FormField> = {
  INVALID_TITLE: 'title',
  INVALID_DESCRIPTION: 'description',
  JOB_ROLE_NOT_FOUND: 'jobRoleId',
  INVALID_PERIOD: 'endDate',
  INVALID_TARGET_COUNT: 'targetCount',
  INVALID_IMAGE_TYPE: 'image',
  IMAGE_TOO_LARGE: 'image',
  INVALID_IMAGE: 'image',
}

const emptyForm = (): ChallengeForm => ({
  title: '',
  description: '',
  jobRoleId: '',
  startDate: '',
  endDate: '',
  targetCount: '',
})

/**
 * A-03 챌린지 등록 폼의 상태 (F1312, 화면설계서 3.5).
 * 이미지(직접 올리기·AI로 만들기)는 useChallengeImage 가 갖고, 오류 문구도 거기서 정한다.
 * reloadItems: 등록이 끝나면 목록을 다시 읽는다. 실패하면 던지고, 그 오류는 등록 오류와 같이 폼 아래에 보인다.
 */
export function useChallengeCreateForm(reloadItems: () => Promise<void>) {
  const form = reactive<ChallengeForm>(emptyForm())
  const errors = reactive<Record<string, string>>({})
  const formError = ref('')
  const submitting = ref(false)
  const image = useChallengeImage(takeImageSubject)

  // 서버 검사와 같은 기준. 먼저 걸러서 왕복을 줄인다. 값만 읽고 오류 칸은 건드리지 않는다.
  function collectErrors(): Record<string, string> {
    const found: Record<string, string> = {}
    if (!form.title.trim()) found.title = '제목을 입력해 주세요.'
    else if (form.title.trim().length > 255) found.title = '제목은 255자 이하로 입력해 주세요.'
    if (form.description.length > 2000) found.description = '설명은 2,000자 이하로 입력해 주세요.'
    if (!form.jobRoleId) found.jobRoleId = '직무를 골라 주세요.'
    if (!form.startDate) found.startDate = '시작일을 골라 주세요.'
    if (!form.endDate) found.endDate = '종료일을 골라 주세요.'
    else if (form.startDate && form.endDate < form.startDate)
      found.endDate = '종료일은 시작일과 같거나 뒤여야 해요.'
    const target = Number(form.targetCount)
    if (!Number.isInteger(target) || target < 1 || target > 365)
      found.targetCount = '목표 횟수는 1~365 사이로 입력해 주세요.'
    return found
  }

  function validate(): boolean {
    for (const key of Object.keys(errors)) errors[key] = ''
    Object.assign(errors, collectErrors())
    return !Object.values(errors).some(Boolean)
  }

  // AI 그림은 제목·설명·직무를 보고 그리므로, 그 칸에 문제가 있으면 부르지 않고 그 칸에 알린다.
  function takeImageSubject(): ImageDraftRequest | null {
    const found = collectErrors()
    for (const key of ['title', 'description', 'jobRoleId']) errors[key] = found[key] ?? ''
    if (found.title || found.description || found.jobRoleId) return null
    const { title, description, jobRoleId } = form
    return { title: title.trim(), description, jobRoleId: Number(jobRoleId) }
  }

  // 오류가 보이는 칸은 값이 바뀔 때 다시 검사해 고치는 즉시 지운다(다시 제출하지 않아도). 오류가 없던 칸에는 새 오류를 띄우지 않는다.
  // 종료일 오류는 시작일에 기대므로 시작일이 바뀌어도 함께 다시 검사한다.
  watch(
    () => ({ ...form }),
    (after, before) => {
      const changed = changedFields(before, after)
      if (changed.includes('startDate')) changed.push('endDate')
      if (!changed.length) return
      Object.assign(errors, refreshShownErrors(errors, collectErrors(), changed))
    },
  )

  async function submit() {
    if (submitting.value) return
    formError.value = ''
    // 둘 다 검사해야 입력칸 오류와 이미지 오류가 한 번에 보인다
    const isFormValid = validate()
    const isImageReady = image.checkBeforeSubmit()
    if (!isFormValid || !isImageReady) return
    submitting.value = true
    try {
      await createChallenge({ ...form, title: form.title.trim(), image: image.file.value })
      Object.assign(form, emptyForm())
      image.reset()
      await reloadItems()
    } catch (e) {
      const err = toApiError(e)
      const field = FIELD_OF_CODE[err.code]
      if (err.status === 413) image.setError('이미지는 5MB 이하로 올려 주세요.')
      else if (field === 'image') image.setError(err.message)
      else if (field) errors[field] = err.message
      else formError.value = err.message
    } finally {
      submitting.value = false
    }
  }

  return { form, errors, formError, submitting, image, submit }
}
