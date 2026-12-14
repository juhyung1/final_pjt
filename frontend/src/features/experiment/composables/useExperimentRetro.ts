import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import {
  getExperiment,
  normalizeCoaching,
  saveRetrospective,
  validateRetrospective,
} from '@/api/experiments'
import { collectRetroLinks, mapRetroLinkErrors } from '@/api/retroLinkRules'
import { useAiJob } from '@/composables/useAiJob'
import { useDraft } from '@/composables/useDraft'
import { focusFirstInvalid } from '@/composables/useFocusFirstInvalid'
import { useAuthStore } from '@/stores/auth'
import { queryWithAiJobId, shouldOpenAiJob } from '@/utils/aiJobQuery'
import { draftKey } from '@/utils/draft'
import { applyBlurError } from '@/utils/fieldValidation'
import { isRetroJobOf, retroEntry } from '../retroEntry'
import type { RetroFormValues } from '../types/view'
import type { ApiError } from '@/types/api'
import type { Experiment, RawCoaching } from '@/types/experiment'

const emptyForm = (): RetroFormValues => ({
  actual: '',
  outputLink: '',
  extraLinks: [],
  difficulty: '',
  retryIntent: null,
})

/**
 * S-15 회고 작성의 데이터와 동작. 진행 중인 실험에서 "저장하고 완료하기"를 누르면 PUT /experiments/{id}/retrospective 로
 * 회고를 저장하고(서버가 실험을 완료로 바꾸고 재분석을 요청한다), 이어서 AI 회고 코칭(POST /ai-jobs, feature=RETRO)을 요청한다.
 * AI 가 실패하거나 시간이 초과돼도 회고는 이미 저장된 상태라서 "다시 시도"만 보여 준다.
 * 진행 중이 아닌 실험으로 들어오면 S-14 로 보낸다. 방금 이 화면에서 저장한 경우만 완료 상태로 남아 코칭을 보여 준다.
 * 예외: 알림에서 ?aiJobId= 를 달고 들어온 완료 실험은 그 RETRO 작업을 GET 으로 읽어 코칭 결과만 보여 준다(viewOnly).
 * 작업이 없거나(404) 이 실험의 RETRO 작업이 아니면 S-14 로 보낸다.
 * 코칭 요청을 서버가 접수하면 주소에 ?aiJobId= 를 남긴다. 코칭을 기다리는 중 새로고침하면 위 알림 경로(viewOnly)로 같은 작업을 이어서 기다린다.
 */
export function useExperimentRetro() {
  const route = useRoute()
  const router = useRouter()
  const ai = useAiJob<RawCoaching>()

  const id = computed(() => String(route.params.id))
  const aiJobId = computed(() => {
    const value = route.query.aiJobId
    return typeof value === 'string' && /^\d+$/.test(value) ? value : ''
  })
  const experiment = ref<Experiment | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  const form = reactive<RetroFormValues>(emptyForm())
  const fieldErrors = ref<Record<string, string>>({})
  const formError = ref('')
  const requestId = ref<string | null>(null)
  const saving = ref(false)
  const saved = ref(false) // 이 화면에서 회고 저장에 성공했다
  const conflict = ref('') // 저장하려는데 이미 진행 중이 아니라고 한 경우(409) 문구
  const viewOnly = ref(false) // 알림으로 들어온 완료 실험: 폼 없이 저장된 코칭 결과만 본다

  // 쓰던 회고는 sessionStorage 에 임시저장한다(useDraft). 실험 번호별로 따로 두고, 저장에 성공하면 지운다.
  const auth = useAuthStore()
  const draft = useDraft<RetroFormValues>({
    key: () => (auth.user === null ? null : draftKey('retro', auth.user.id, id.value)),
    source: () => ({ ...form, extraLinks: [...form.extraLinks] }),
    apply: (value) => {
      Object.assign(form, value, { extraLinks: [...value.extraLinks] })
    },
  })

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const data = await getExperiment(id.value)
      if (seq !== requestSeq) return
      // 진행 중이 아니면 회고를 쓸 수 없다. 상세 화면(S-14)이 상태별로 안내한다.
      const entry = retroEntry(data.status, aiJobId.value)
      if (entry === 'result') {
        const opened = await openSavedCoaching(data.id)
        if (seq !== requestSeq) return
        if (opened) {
          experiment.value = data
          viewOnly.value = true
          return
        }
      }
      if (entry !== 'input') {
        router.replace({ name: 'ExperimentDetail', params: { id: id.value } })
        return
      }
      experiment.value = data
      draft.start()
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

  // 알림이 가리킨 코칭 작업을 읽는다. 없거나(404) 이 실험의 RETRO 작업이 아니면 false.
  async function openSavedCoaching(experimentId: number): Promise<boolean> {
    try {
      return await ai.open(Number(aiJobId.value), 'RETRO', { experimentId }, (job) =>
        isRetroJobOf(job, experimentId),
      )
    } catch (e) {
      if (toApiError(e).status === 404) return false
      throw e
    }
  }

  // 다른 실험(또는 다른 알림 작업)으로 바뀌면 입력·저장 결과·AI 요청을 모두 비운다. 화면과 저장 대상이 어긋나지 않게 한다.
  watch(
    [id, aiJobId],
    (next, prev) => {
      if (route.name !== 'ExperimentRetro') return
      // 이 화면이 방금 접수해 주소에 남긴 작업이면 다시 열지 않는다(폼을 비우고 대기 화면을 끊지 않게).
      if (
        prev !== undefined &&
        next[0] === prev[0] &&
        saved.value &&
        aiJobId.value !== '' &&
        !shouldOpenAiJob(aiJobId.value, ai.jobId.value)
      )
        return
      // 폼을 비우기 전에 앞 실험의 임시저장을 마무리하고 멈춘다(비워진 값이 앞 칸을 덮어쓰지 않게)
      draft.stop()
      Object.assign(form, emptyForm())
      fieldErrors.value = {}
      formError.value = ''
      requestId.value = null
      saved.value = false
      conflict.value = ''
      viewOnly.value = false
      experiment.value = null
      ai.discard()
      load()
    },
    { immediate: true },
  )

  function clearError(field: string) {
    if (fieldErrors.value[field]) fieldErrors.value = { ...fieldErrors.value, [field]: '' }
  }

  // 칸을 벗어나면(blur) 그 칸만 검사해 오류를 보인다. 오류가 보이는 칸은 입력하는 즉시 지워진다(clearError).
  function validateField(field: string) {
    const fresh = fieldErrorMap(validateRetrospective(form))
    fieldErrors.value = applyBlurError(fieldErrors.value, fresh, field)
  }

  async function save() {
    if (saving.value || saved.value || !experiment.value) return
    formError.value = ''
    requestId.value = null
    const problems = validateRetrospective(form)
    if (problems.length) {
      fieldErrors.value = fieldErrorMap(problems)
      formError.value = '입력한 내용을 확인해 주세요.'
      void focusFirstInvalid()
      return
    }
    fieldErrors.value = {}

    saving.value = true
    const targetId = experiment.value.id
    try {
      const next = await saveRetrospective(targetId, form)
      if (String(targetId) !== id.value) return
      experiment.value = next
      saved.value = true
      draft.markSubmitted()
      requestCoaching()
    } catch (e) {
      if (String(targetId) !== id.value) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
      } else if (err.status === 404) {
        experiment.value = null
        error.value = err
      } else if (err.status === 409) {
        // 앞선 저장이 서버에는 들어갔는데 응답만 끊긴 경우일 수 있다. 실험을 다시 읽어
        // 이미 완료됐고 같은 회고가 있으면 저장 성공으로 보고 코칭을 이어서 요청한다.
        const recovered = await recoverSaved(targetId)
        if (String(targetId) !== id.value) return
        if (recovered) {
          experiment.value = recovered
          saved.value = true
          draft.markSubmitted()
          requestCoaching()
        } else {
          conflict.value = err.message
        }
      } else {
        requestId.value = err.requestId
        // 서버의 outputLinks[i] 오류는 그 링크를 적은 칸(outputLink·extraLinks.n)으로 옮긴다.
        const mapped = mapRetroLinkErrors(err.fieldErrors, form)
        fieldErrors.value = fieldErrorMap(mapped)
        const loose = mapped.filter((f) => !(f.field in form) && !f.field.startsWith('extraLinks.'))
        formError.value =
          err.status === 400 && err.fieldErrors.length && loose.length === 0
            ? '입력한 내용을 확인해 주세요.'
            : [err.message, ...loose.map((f) => f.reason)].join(' ')
        void focusFirstInvalid()
      }
    } finally {
      saving.value = false
    }
  }

  async function recoverSaved(targetId: number): Promise<Experiment | null> {
    try {
      const current = await getExperiment(targetId)
      const retro = current.retrospective
      // 저장된 회고가 지금 폼의 모든 값과 같을 때만 성공으로 본다. 하나라도 다르면 고친 내용이 저장되지 않은 것이다.
      const text = (v: string | null | undefined) => (v ?? '').trim()
      const same =
        retro !== null &&
        text(retro.actual) === text(form.actual) &&
        retro.outputLinks.join('\n') === collectRetroLinks(form).join('\n') &&
        text(retro.difficulty) === text(form.difficulty) &&
        (retro.retryIntent ?? null) === (form.retryIntent ?? null)
      return current.status === 'COMPLETED' && same ? current : null
    } catch {
      return null
    }
  }

  // --- AI 회고 코칭 ---
  function requestCoaching() {
    ai.start('RETRO', { experimentId: Number(id.value) })
  }

  // 서버가 코칭 작업을 접수하면 주소에 id 를 남긴다(기다리는 중 새로고침해도 같은 작업을 이어 간다).
  watch(
    () => ai.jobId.value,
    (jobId) => {
      if (route.name !== 'ExperimentRetro' || !saved.value) return
      const next = queryWithAiJobId(route.query, jobId)
      if (next) router.replace({ name: 'ExperimentRetro', params: { id: id.value }, query: next })
    },
  )

  const coaching = computed(() =>
    ai.status.value === 'succeeded' ? normalizeCoaching(ai.result.value, Number(id.value)) : null,
  )
  // 한도 초과(429 AI_RATE_LIMITED) 문구는 AiStatus 가 공통 함수(aiErrorMessage)로 만든다. 여기서 따로 덮어쓰지 않는다.
  const aiError = computed(() => ai.error.value)

  return {
    id,
    ai,
    aiError,
    requestCoaching,
    coaching,
    experiment,
    loading,
    error,
    form,
    fieldErrors,
    formError,
    requestId,
    saving,
    saved,
    conflict,
    viewOnly,
    draftRestored: draft.restored,
    discardDraft: draft.discard,
    draftSavedAt: draft.lastSavedAt,
    leaveOpen: draft.leaveOpen,
    confirmLeave: draft.confirmLeave,
    load,
    save,
    clearError,
    validateField,
  }
}
