import { computed, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter, type RouteLocationNormalized } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  createExperience,
  getExperience,
  updateExperience,
  validateExperience,
} from '@/api/experiences'
import { useDraft } from '@/composables/useDraft'
import { useAuthStore } from '@/stores/auth'
import type { ApiError, FieldError } from '@/types/api'
import type { ExperiencePayload } from '@/types/experience'
import { draftKey } from '@/utils/draft'
import { applyBlurError } from '@/utils/fieldValidation'
import { todayString } from '@/utils/formatDate'
import type { ExperienceFormState, FieldErrorMap } from '../types/form'

const FIELD_NAMES = ['doneDate', 'type', 'title', 'task', 'outputLink'] as const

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
    doneDate: todayString(),
    type: '',
    title: '',
    task: '',
    outputLink: '',
    competencies: [],
  })

  // 작성 중인 내용은 sessionStorage 에 임시저장한다(useDraft). 나갈 때 확인은 아래 기존 확인창이 맡아서 guard 를 끈다.
  const auth = useAuthStore()
  let serverUpdatedAt: number | undefined
  const draft = useDraft<ExperienceFormState>({
    key: () =>
      auth.user === null ? null : draftKey('experience', auth.user.id, editId.value ?? 'new'),
    source: () => ({ ...form, competencies: form.competencies.map((t) => ({ ...t })) }),
    apply: (value) => {
      Object.assign(form, value, { competencies: value.competencies.map((t) => ({ ...t })) })
    },
    serverUpdatedAt: () => serverUpdatedAt,
    guard: false,
  })

  // 입력 중 나가기(취소 버튼·다른 화면으로 이동)를 막고 확인을 묻는다. Figma S-07 상태 메모 "작성 중인 내용이 사라져요".
  const snapshot = ref('')
  const serialize = () => JSON.stringify(form)
  const isDirty = computed(() => serialize() !== snapshot.value)
  const leaveOpen = ref(false)
  let leaveTarget: RouteLocationNormalized | null = null
  let leaveAllowed = false

  const loading = ref(false) // 수정할 기록을 불러오는 중
  const loadError = ref<ApiError | null>(null)
  const submitting = ref(false)
  const fieldErrors = ref<FieldErrorMap>({})
  const formError = ref('')
  const formRequestId = ref<string | null>(null)

  function clearError(field: keyof FieldErrorMap) {
    if (fieldErrors.value[field]) fieldErrors.value = { ...fieldErrors.value, [field]: '' }
  }

  // 칸을 벗어나면(blur) 그 칸만 검사해 오류를 보인다. 오류가 보이는 칸은 입력하는 즉시 지워진다(clearError).
  function validateField(field: keyof FieldErrorMap) {
    const reason = validateExperience(buildPayload()).find((p) => p.field === field)?.reason ?? ''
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
    form.doneDate = todayString()
    form.type = ''
    form.title = ''
    form.task = ''
    form.outputLink = ''
    form.competencies = []
    fieldErrors.value = {}
    formError.value = ''
    formRequestId.value = null
    loadError.value = null
  }

  // 불러오는 중에 다른 기록(또는 새 작성)으로 바뀌면 늦게 온 이전 응답은 버린다.
  // 그래야 B 기록 폼에 A 기록 값이 채워져 B 로 저장되는 일이 없다.
  let requestSeq = 0
  async function init() {
    const seq = ++requestSeq
    // 폼을 비우기 전에 앞 기록의 임시저장을 마무리하고 멈춘다(비워진 값이 앞 기록 칸을 덮어쓰지 않게)
    draft.stop()
    resetForm()
    loading.value = false
    leaveAllowed = false
    serverUpdatedAt = undefined
    if (editId.value === null) {
      snapshot.value = serialize()
      draft.start()
      return
    }
    loading.value = true
    try {
      const record = await getExperience(editId.value)
      if (seq !== requestSeq) return
      form.doneDate = record.doneDate
      form.type = record.type
      form.title = record.title ?? ''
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
  watch(
    () => [route.name, route.params.id],
    () => {
      if (route.name === 'ExperienceNew' || route.name === 'ExperienceEdit') init()
    },
    { immediate: true },
  )

  function buildPayload(): ExperiencePayload {
    return {
      doneDate: form.doneDate,
      type: form.type,
      title: form.title.trim(),
      task: form.task.trim(),
      outputLink: form.outputLink.trim() || null,
      competencies: form.competencies.map((t) => ({
        competencyId: t.competencyId,
        level: t.level,
      })),
    }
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
    onInvalid()
  }

  async function onSubmit() {
    if (submitting.value) return
    formError.value = ''
    formRequestId.value = null

    const payload = buildPayload()
    const problems = validateExperience(payload)
    if (problems.length) {
      applyFieldErrors(problems)
      formError.value = '입력한 내용을 확인해 주세요.'
      onInvalid()
      return
    }
    fieldErrors.value = {}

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
        const { id } = await createExperience(payload)
        draft.markSubmitted()
        // S-08 이 query.checkin=new 를 보고 1분 체크인(S-09)을 연다.
        await router.replace({
          name: 'ExperienceDetail',
          params: { id },
          query: { checkin: 'new' },
        })
      }
    } catch (e) {
      onSaveError(toApiError(e))
    } finally {
      submitting.value = false
    }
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

  // 작성 중에 다른 화면으로 가려 하면 막고 확인창을 연다. 저장 중(submitting)·확인한 뒤(leaveAllowed)에는 통과시킨다.
  onBeforeRouteLeave((to) => {
    if (leaveAllowed || submitting.value || !isDirty.value) return true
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
    draftRestored: draft.restored,
    discardDraft: draft.discard,
    draftSavedAt: draft.lastSavedAt,
    clearError,
    validateField,
    init,
    onSubmit,
    onCancel,
    leaveOpen,
    confirmLeave,
  }
}
