import { computed, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter, type RouteLocationNormalized } from 'vue-router'
import { toApiError } from '@/api/http'
import { getExperience, updateExperience, validateExperience } from '@/api/experiences'
import { seoulToday } from '@/api/challengeStreak'
import { getExperiment } from '@/api/experiments'
import { clearTextSkillResult } from '@/utils/textSkillJobStore'
import { useDraft } from '@/composables/useDraft'
import { useAuthStore } from '@/stores/auth'
import type { ApiError, FieldError } from '@/types/api'
import type { ExperiencePayload } from '@/types/experience'
import { draftKey } from '@/utils/draft'
import { applyBlurError } from '@/utils/fieldValidation'
import { experienceTitleInput } from '@/utils/experienceTitle'
import { experimentToExperienceDraft, parseFromExperiment } from '@/utils/experimentToExperience'
import { firstErrorStep, initialStep, stepOfField, type ExperienceStep } from '../experienceSteps'
import type { CheckinFormValues, ExperienceFormState, FieldErrorMap } from '../types/form'
import { useNewRecordCheckin } from './useNewRecordCheckin'

/** 임시저장 값. checkin 은 새 기록에만 있고, 이 칸이 생기기 전의 임시저장에는 없다. */
type ExperienceDraft = ExperienceFormState & { checkin?: CheckinFormValues }

const FIELD_NAMES = ['doneDate', 'endDate', 'type', 'title', 'task', 'outputLink'] as const

function isTagField(field: string): boolean {
  return (
    field === 'competencies' ||
    field.startsWith('competencies[') ||
    field.startsWith('competencies.')
  )
}

/**
 * S-07 경험 기록 작성·수정 폼의 상태와 동작. /experiences/new 는 작성, /experiences/:id/edit 는 수정이다.
 * onInvalid 는 오류가 생긴 뒤 첫 오류 칸으로 포커스를 옮기는 일(화면이 아는 DOM)을 부모에게 맡긴다.
 */
export function useExperienceForm(onInvalid: () => void) {
  const route = useRoute()
  const router = useRouter()

  const editId = computed(() => (route.params.id ? String(route.params.id) : null))
  const isEdit = computed(() => editId.value !== null)

  const form = reactive<ExperienceFormState>({
    // 서버·달력 max 와 같은 서울 날짜. 브라우저 날짜면 서울보다 하루 앞선 시간대에서 기본값이 오늘 이후가 된다(PR #687 Codex P2)
    doneDate: seoulToday(),
    endDate: '',
    ongoing: false,
    type: '',
    title: '',
    task: '',
    outputLink: '',
    competencies: [],
  })

  // 새 기록은 체크아웃을 함께 받는다(수정 화면에는 없다)
  const checkout = useNewRecordCheckin()

  // 작성 중인 내용은 sessionStorage 에 임시저장한다(useDraft). 나갈 때 확인은 아래 기존 확인창이 맡아서 guard 를 끈다.
  const auth = useAuthStore()
  let serverUpdatedAt: number | undefined
  const draft = useDraft<ExperienceDraft>({
    key: () =>
      auth.user === null ? null : draftKey('experience', auth.user.id, editId.value ?? 'new'),
    source: () => ({
      ...form,
      competencies: form.competencies.map((t) => ({ ...t })),
      checkin: isEdit.value ? undefined : { ...checkout.values },
    }),
    apply: ({ checkin, competencies, ...rest }) => {
      Object.assign(form, rest, { competencies: competencies.map((t) => ({ ...t })) })
      checkout.restore(checkin)
    },
    serverUpdatedAt: () => serverUpdatedAt,
    guard: false,
  })

  // 입력 중 나가기(취소 버튼·다른 화면으로 이동)를 막고 확인을 묻는다. Figma S-07 상태 메모 "작성 중인 내용이 사라져요".
  const snapshot = ref('')
  const serialize = () => JSON.stringify([form, checkout.values])
  const isDirty = computed(() => serialize() !== snapshot.value)
  const leaveOpen = ref(false)
  let leaveTarget: RouteLocationNormalized | null = null
  let leaveAllowed = false

  // "이 실험을 경험으로 기록하기"(?fromExperiment=<실험 id>)로 열렸을 때의 상태.
  //   prefillNotice: 'filled' 실험 내용으로 채웠다 | 'failed' 실험을 못 불러와 빈 양식이다 | 'missing' 없는·남의 실험이라 빈 양식이다
  //   fromExperimentId: 저장 뒤 비교 화면으로 돌아갈 완료된 실험 id(채우지 못했거나 완료가 아니면 null)
  //   experimentJobId: 그 실험의 직무. 체크아웃 관련 직무 기본값과 역량 태그 영역에 넘긴다
  const prefillNotice = ref<'' | 'filled' | 'failed' | 'missing'>('')
  const fromExperimentId = ref<number | null>(null)
  const experimentJobId = ref<number | null>(null)

  const loading = ref(false) // 수정할 기록이나 실험을 불러오는 중
  const loadError = ref<ApiError | null>(null)
  const submitting = ref(false)
  const fieldErrors = ref<FieldErrorMap>({})
  const formError = ref('')
  const formRequestId = ref<string | null>(null)

  // 작성 단계(한 일 → 역량 → 체크아웃). 수정은 두 단계다
  const step = ref<ExperienceStep>(1)
  const isLastStep = computed(() => step.value === (isEdit.value ? 2 : 3))

  function clearError(field: keyof FieldErrorMap) {
    if (fieldErrors.value[field]) fieldErrors.value = { ...fieldErrors.value, [field]: '' }
  }

  // 칸을 벗어나면(blur) 그 칸만 검사해 오류를 보인다. 오류가 보이는 칸은 입력하는 즉시 지워진다(clearError).
  function validateField(field: keyof FieldErrorMap) {
    const reason =
      validateExperience(buildPayload(), !isEdit.value).find((p) => p.field === field)?.reason ?? ''
    fieldErrors.value = applyBlurError(fieldErrors.value, { [field]: reason }, field)
  }

  // 서버·클라이언트 fieldErrors([{ field, reason }])를 입력칸별 문구로 바꾼다.
  // competencies, competencies[0].level 같은 이름은 모두 태그 영역 아래에 모은다.
  // 칸에 못 붙이는 오류는 돌려줘서 폼 위 문구로 보낸다.
  function applyFieldErrors(list: FieldError[]): string[] {
    const next: FieldErrorMap = {}
    const loose: string[] = []
    for (const { field, reason } of list) {
      const name = FIELD_NAMES.find((n) => n === field)
      if (name) next[name] = next[name] ?? reason
      else if (isTagField(field))
        next.competencies = next.competencies ? `${next.competencies} ${reason}` : reason
      else loose.push(`${field}: ${reason}`)
    }
    fieldErrors.value = next
    return loose
  }

  function resetForm() {
    form.doneDate = seoulToday()
    form.endDate = ''
    form.ongoing = false
    form.type = ''
    form.title = ''
    form.task = ''
    form.outputLink = ''
    form.competencies = []
    fieldErrors.value = {}
    formError.value = ''
    formRequestId.value = null
    loadError.value = null
    prefillNotice.value = ''
    fromExperimentId.value = null
    experimentJobId.value = null
    checkout.reset()
  }

  // 불러오는 중에 다른 기록(또는 새 작성)으로 바뀌면 늦게 온 이전 응답은 버린다.
  // 그래야 B 기록 폼에 A 기록 값이 채워져 B 로 저장되는 일이 없다.
  let requestSeq = 0

  /**
   * 실험(과 회고)을 읽어 제목(실험 이름)·"한 일"·결과물 링크를 채운다. 저장하지 않고 모두 고칠 수 있다.
   * 처음 열 때만 채운다: 임시저장을 되살렸거나(restoredDraft) 그 사이 폼이 바뀌었으면 입력을 덮어쓰지 않는다.
   */
  async function prefillFromExperiment(experimentId: number, seq: number) {
    loading.value = true
    try {
      const experiment = await getExperiment(experimentId)
      if (seq !== requestSeq) return
      experimentJobId.value = experiment.jobRoleId
      if (experiment.status === 'COMPLETED') fromExperimentId.value = experiment.id
      if (draft.restored.value || serialize() !== snapshot.value) {
        checkout.fillExperimentJob(experiment.jobRoleId)
        return
      }
      const filled = experimentToExperienceDraft(experiment)
      // 채운 값이 처음 값이 되게 임시저장을 다시 시작한다(채우기만 한 채 나가도 작성 중 확인이 뜨지 않게)
      draft.stop()
      form.title = experienceTitleInput(filled)
      form.task = filled.task
      form.outputLink = filled.outputLink
      // 날짜는 오늘이 아니라 실험을 끝낸 날로 채운다(알 수 없으면 오늘 그대로).
      if (filled.doneDate) form.doneDate = filled.doneDate
      checkout.fillExperimentJob(filled.jobRoleId)
      snapshot.value = serialize()
      draft.start()
      prefillNotice.value = 'filled'
    } catch (e) {
      if (seq !== requestSeq) return
      const status = toApiError(e).status
      prefillNotice.value = status === 403 || status === 404 ? 'missing' : 'failed'
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  async function init() {
    const seq = ++requestSeq
    // 폼을 비우기 전에 앞 기록의 임시저장을 마무리하고 멈춘다(비워진 값이 앞 기록 칸을 덮어쓰지 않게)
    draft.stop()
    resetForm()
    loading.value = false
    leaveAllowed = false
    step.value = initialStep(isEdit.value, route.query)
    serverUpdatedAt = undefined
    if (editId.value === null) {
      snapshot.value = serialize()
      draft.start()
      checkout.loadRoles()
      const fromExperiment = parseFromExperiment(route.query.fromExperiment)
      if (fromExperiment !== null) await prefillFromExperiment(fromExperiment, seq)
      return
    }
    loading.value = true
    try {
      const record = await getExperience(editId.value)
      if (seq !== requestSeq) return
      form.doneDate = record.doneDate
      form.endDate = record.endDate ?? ''
      form.ongoing = record.ongoing ?? false
      form.type = record.type
      // 제목 없이 저장된 옛 기록은 목록·상세에 보이는 이름(한 일 첫 줄)을 미리 채워 빈 칸으로 두지 않는다
      form.title = experienceTitleInput(record)
      form.task = record.task
      form.outputLink = record.outputLink ?? ''
      form.competencies = record.competencies.map((t) => ({ ...t }))
      snapshot.value = serialize()
      const updated = Date.parse(record.updatedAt ?? '')
      serverUpdatedAt = Number.isNaN(updated) ? undefined : updated
      draft.start()
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) router.push('/')
      else loadError.value = err
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  // 저장하고 S-08 로 옮기는 동안에도 :id 가 바뀌어 보이므로, 이 화면의 라우트일 때만 불러온다.
  // 쿼리만 바뀐 경우(AI 작업 id 를 주소에 남기거나 지울 때)는 다시 불러오지 않는다. 배열을 돌려주면 쿼리가 바뀔 때도 새 배열이라 감시가 돌아
  // 폼이 loading 으로 내려갔다 올라오고 그 안의 AI 추천 상태(실패 안내·추천 칩)가 사라진다. 그래서 원시 문자열 하나로 비교한다.
  watch(
    () => `${String(route.name ?? '')}/${String(route.params.id ?? '')}`,
    () => {
      if (route.name === 'ExperienceNew' || route.name === 'ExperienceEdit') init()
    },
    { immediate: true },
  )

  // 이미 열린 수정 화면에서 AI 추천 알림(?step=2)을 눌러도 역량 단계로 간다. 폼은 다시 불러오지 않아 쓰던 글이 남는다.
  // 읽은 표시는 주소에서 지운다. 남겨 두면 같은 알림을 다시 눌러도 주소가 그대로라 움직이지 않는다.
  watch(
    () => route.query.step,
    (value) => {
      if (value !== '2' || route.name !== 'ExperienceEdit') return
      step.value = 2
      const query = { ...route.query }
      delete query.step
      router.replace({ query })
    },
    { immediate: true },
  )

  function buildPayload(): ExperiencePayload {
    return {
      doneDate: form.doneDate,
      endDate: form.ongoing ? null : form.endDate || null,
      ongoing: form.ongoing,
      type: form.type,
      // 수정은 제목이 필수가 아니다. 지우고 저장하면 한 일 첫 줄을 제목으로 남긴다
      title: isEdit.value ? experienceTitleInput(form) : form.title.trim(),
      task: form.task.trim(),
      outputLink: form.outputLink.trim() || null,
      competencies: form.competencies.map((t) => ({
        competencyId: t.competencyId,
        level: t.level,
      })),
    }
  }

  /** 오류가 있는 가장 앞 단계로 돌아간 뒤 그 칸으로 초점을 옮긴다 */
  function showInvalid() {
    step.value = firstErrorStep(fieldErrors.value, checkout.errors.value) ?? step.value
    onInvalid()
  }

  /** 지금 단계의 칸만 검사하고 다음 단계로 간다 */
  function nextStep() {
    const problems = validateExperience(buildPayload(), !isEdit.value)
    applyFieldErrors(problems.filter(({ field }) => stepOfField(field) === step.value))
    formError.value = ''
    formRequestId.value = null
    if (Object.values(fieldErrors.value).some(Boolean)) showInvalid()
    else step.value = (step.value + 1) as ExperienceStep
  }

  function prevStep() {
    if (step.value > 1) step.value = (step.value - 1) as ExperienceStep
  }

  function onSaveError(err: ApiError) {
    if (err.status === 403) {
      router.push('/')
      return
    }
    if (err.status === 404 && isEdit.value) {
      loadError.value = err
      return
    }
    const loose = applyFieldErrors(err.fieldErrors)
    if (err.status === 400 && err.fieldErrors.length && loose.length === 0) {
      formError.value = '입력한 내용을 확인해 주세요.'
    } else {
      formError.value = [err.message, ...loose].join(' ')
    }
    formRequestId.value = err.requestId
    showInvalid()
  }

  async function onSubmit() {
    if (submitting.value) return
    if (!isLastStep.value) return nextStep()
    formError.value = ''
    formRequestId.value = null

    const payload = buildPayload()
    const problems = validateExperience(payload, !isEdit.value)
    const isCheckoutValid = isEdit.value || checkout.validate()
    applyFieldErrors(problems)
    if (problems.length || !isCheckoutValid) {
      formError.value = '입력한 내용을 확인해 주세요.'
      showInvalid()
      return
    }

    submitting.value = true
    try {
      if (editId.value !== null) {
        await updateExperience(editId.value, payload)
        draft.markSubmitted()
        // 수정하면 관련 분석이 오래된 것으로 바뀐다. S-08 이 query.updated 를 보고 안내한다.
        await router.replace({
          name: 'ExperienceDetail',
          params: { id: editId.value },
          query: { updated: '1' },
        })
      } else {
        await saveNewRecord(payload)
      }
    } catch (e) {
      onSaveError(toApiError(e))
    } finally {
      submitting.value = false
    }
  }

  // 경험을 먼저 저장하고 그 id 로 체크아웃을 저장한다. 체크아웃만 실패하면 이 화면에 남는다.
  async function saveNewRecord(payload: ExperiencePayload) {
    const seq = requestSeq
    const values = { ...checkout.values }
    const experimentId = fromExperimentId.value
    const id = await checkout.saveExperience(payload)
    if (seq !== requestSeq) return
    // 여기서 임시저장을 지운다. 새로고침해도 같은 기록이 두 번 만들어지지 않는다
    draft.markSubmitted()
    clearTextSkillResult(sessionStorage) // 저장했으니 저장 전 추천 결과는 더 필요 없다
    const isSaved = await checkout.saveCheckin(values, id, payload.doneDate)
    if (seq !== requestSeq) return
    if (isSaved) await checkout.leaveAfterSave(id, experimentId)
    else showInvalid()
  }

  function goBack() {
    if (window.history.state?.back) router.back()
    else if (editId.value !== null)
      router.push({ name: 'ExperienceDetail', params: { id: editId.value } })
    else router.push({ name: 'ExperienceList' })
  }

  function onCancel() {
    if (!isDirty.value) goBack()
    else {
      leaveTarget = null
      leaveOpen.value = true
    }
  }

  // 방금 저장한 기록의 상세로 가는 것은 묻지 않는다. 저장한 뒤 경험 칸을 더 고쳤으면 그 내용을 잃으므로 묻는다
  const isSavedRecord = (to: RouteLocationNormalized) =>
    to.name === 'ExperienceDetail' &&
    String(to.params.id) === String(checkout.savedId.value) &&
    checkout.isSameAsSaved(buildPayload())

  // 작성 중에 다른 화면으로 가려 하면 막고 확인창을 연다. 저장 중(submitting)·확인한 뒤(leaveAllowed)에는 통과시킨다.
  onBeforeRouteLeave((to) => {
    if (leaveAllowed || submitting.value || !isDirty.value || isSavedRecord(to)) return true
    leaveTarget = to
    leaveOpen.value = true
    return false
  })

  function confirmLeave() {
    leaveAllowed = true
    leaveOpen.value = false
    if (leaveTarget) router.push(leaveTarget)
    else goBack()
  }

  /** 임시저장을 버려도 실험 직무 기본값은 다시 채운다 */
  function discardDraft() {
    draft.discard()
    checkout.fillExperimentJob(experimentJobId.value)
  }

  return {
    form,
    editId,
    isEdit,
    loading,
    loadError,
    submitting,
    fieldErrors,
    formError,
    formRequestId,
    prefillNotice,
    experimentJobId,
    checkout,
    draftRestored: draft.restored,
    discardDraft,
    draftSavedAt: draft.lastSavedAt,
    clearError,
    validateField,
    init,
    step,
    isLastStep,
    prevStep,
    onSubmit,
    onCancel,
    leaveOpen,
    confirmLeave,
  }
}
