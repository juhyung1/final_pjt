import { reactive, ref, watch, type Ref } from 'vue'
import { fieldErrorMap, toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import { createExperiment, updateExperiment, validatePlan } from '@/api/experiments'
import { useBlurValidation } from '@/composables/useBlurValidation'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import type { ApiError, FieldError } from '@/types/api'
import type { JobRoleOption } from '@/types/experience'
import type { Experiment, ExperimentPlanInput } from '@/types/experiment'

interface FormSource {
  /** 수정할 실험. 없으면 새로 작성한다. */
  experiment: Experiment | null
  /** 새로 작성할 때 미리 골라 둘 직무 id */
  defaultJobRoleId: number | string | null
}

interface Handlers {
  onSaved: (experiment: Experiment) => void
  onConflict: (error: ApiError) => void
}

// 입력칸에 붙지 않는 오류 문구는 폼 위 한 줄로 모은다.
const KNOWN_FIELDS = ['jobRoleId', 'task', 'budgetMinutes', 'expectedOutput', 'criterion']

/**
 * 실험 계획 입력 모달의 입력값과 저장. 직접 작성(S-13, POST /experiments)과 계획 수정(S-14, PATCH /experiments/{id})이 같이 쓴다.
 * 모달이 열릴 때마다 입력값을 처음 상태로 되돌린다. 수정할 때는 직무를 바꿀 수 없다.
 */
export function useExperimentForm(
  open: Ref<boolean>,
  source: () => FormSource,
  handlers: Handlers,
) {
  const form = reactive({
    jobRoleId: '',
    task: '',
    budgetMinutes: '60',
    expectedOutput: '',
    criterion: '',
  })
  const fieldErrors = ref<Record<string, string>>({})
  const formError = ref('')
  const formRequestId = ref<string | null>(null)
  const submitting = ref(false)

  const jobRoles = ref<JobRoleOption[]>([])
  const jobRolesError = ref('')

  const isEdit = () => source().experiment !== null

  async function loadJobRoles() {
    jobRolesError.value = ''
    try {
      jobRoles.value = await listJobRoles()
    } catch {
      jobRolesError.value = '직무 목록을 불러오지 못했어요. 닫았다가 다시 열어 주세요.'
    }
  }

  // 열릴 때마다 입력값을 처음 상태로 되돌린다.
  watch(open, (isOpen) => {
    if (!isOpen) return
    const { experiment, defaultJobRoleId } = source()
    form.jobRoleId = experiment
      ? String(experiment.jobRoleId ?? '')
      : String(defaultJobRoleId ?? '')
    form.task = experiment?.task ?? ''
    form.budgetMinutes = String(experiment?.budgetMinutes ?? 60)
    form.expectedOutput = experiment?.expectedOutput ?? ''
    form.criterion = experiment?.criterion ?? ''
    fieldErrors.value = {}
    formError.value = ''
    formRequestId.value = null
    if (!experiment && jobRoles.value.length === 0) loadJobRoles()
  }, { immediate: true })

  function buildPayload(): ExperimentPlanInput {
    const payload: ExperimentPlanInput = {
      task: form.task.trim(),
      budgetMinutes: form.budgetMinutes === '' ? '' : Number(form.budgetMinutes),
      expectedOutput: form.expectedOutput.trim(),
      criterion: form.criterion.trim(),
    }
    if (!isEdit()) payload.jobRoleId = form.jobRoleId === '' ? null : Number(form.jobRoleId)
    return payload
  }

  // 칸을 벗어나면 그 칸의 오류를 보이고, 오류가 보이는 칸은 고치는 즉시 지운다(composables/useBlurValidation.ts)
  const validation = useBlurValidation({
    values: () => ({ ...form }),
    validate: () => fieldErrorMap(validatePlan(buildPayload(), { requireJobRole: !isEdit() })),
    errors: fieldErrors,
  })

  function applyFieldErrors(list: FieldError[]): string[] {
    fieldErrors.value = fieldErrorMap(list)
    return list.filter((f) => !KNOWN_FIELDS.includes(f.field)).map((f) => f.reason)
  }

  async function submit() {
    if (submitting.value) return
    formError.value = ''
    formRequestId.value = null
    const payload = buildPayload()
    const problems = validatePlan(payload, { requireJobRole: !isEdit() })
    if (problems.length) {
      applyFieldErrors(problems)
      formError.value = '입력한 내용을 확인해 주세요.'
      void focusFirstInvalid()
      return
    }
    fieldErrors.value = {}

    submitting.value = true
    try {
      const { experiment } = source()
      const saved = experiment
        ? await updateExperiment(experiment.id, payload)
        : await createExperiment(payload)
      handlers.onSaved(saved)
    } catch (e) {
      const err = toApiError(e)
      formRequestId.value = err.requestId
      if (err.status === 409 || err.status === 404) {
        // 다른 곳에서 상태가 바뀌었거나 이미 지워졌다. 화면이 다시 불러오도록 알린다.
        formError.value = err.message
        handlers.onConflict(err)
        return
      }
      const loose = applyFieldErrors(err.fieldErrors)
      formError.value =
        err.status === 400 && err.fieldErrors.length && loose.length === 0
          ? '입력한 내용을 확인해 주세요.'
          : [err.message, ...loose].join(' ')
      void focusFirstInvalid()
    } finally {
      submitting.value = false
    }
  }

  return {
    form,
    fieldErrors,
    formError,
    formRequestId,
    submitting,
    jobRoles,
    jobRolesError,
    onBlur: validation.onBlur,
    submit,
  }
}
