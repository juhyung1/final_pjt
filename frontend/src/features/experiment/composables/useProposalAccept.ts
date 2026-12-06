import { computed, reactive, ref } from 'vue'
import { fieldErrorMap, toApiError } from '@/api/http'
import { acceptProposal, validatePlan } from '@/api/experiments'
import type { AcceptEdits, Experiment, Proposal } from '@/types/experiment'

interface Handlers {
  onAccepted: (experiment: Experiment) => void
  onForbidden: () => void
}

/**
 * S-12 제안 카드 하나의 입력값과 수락. 할 일·시간을 카드 안에서 고칠 수 있고, "이대로 수락"(accept(true))은 고친 값을 버리고 제안 그대로, "수정해서 수락"(accept())은 고친 값을 보낸다.
 * 수락 요청에는 Idempotency-Key 를 붙인다. 응답이 끊겨 다시 눌러도 같은 키로 보내서 실험이 둘이 되지 않는다.
 */
export function useProposalAccept(proposal: () => Proposal, handlers: Handlers) {
  const form = reactive({
    task: proposal().task,
    budgetMinutes: String(proposal().budgetMinutes ?? ''),
  })
  const fieldErrors = ref<Record<string, string>>({})
  const formError = ref('')
  const submitting = ref(false)
  let idempotencyKey: string | null = null

  // 이미 수락한 제안(응답에 실험 id 가 있다)은 다시 수락하지 않고 만든 실험으로 보낸다.
  const accepted = computed(() => proposal().experimentId != null)

  const changed = computed(
    () =>
      form.task.trim() !== proposal().task ||
      form.budgetMinutes.trim() !== String(proposal().budgetMinutes ?? ''),
  )

  async function accept(asIs = false) {
    if (submitting.value || accepted.value) return
    formError.value = ''
    if (asIs) {
      form.task = proposal().task
      form.budgetMinutes = String(proposal().budgetMinutes ?? '')
    }
    const next = { task: form.task.trim(), budgetMinutes: Number(form.budgetMinutes) }
    const edits: AcceptEdits | undefined = changed.value && !asIs ? next : undefined
    if (edits) {
      const problems = validatePlan(next)
      if (problems.length) {
        fieldErrors.value = fieldErrorMap(problems)
        formError.value = '입력한 내용을 확인해 주세요.'
        return
      }
    }
    fieldErrors.value = {}

    idempotencyKey ??= crypto.randomUUID()
    submitting.value = true
    try {
      const experiment = await acceptProposal(proposal().id, idempotencyKey, edits)
      handlers.onAccepted(experiment)
    } catch (e) {
      const err = toApiError(e)
      // 서버가 분명히 거절했으면(4xx) 다음에는 새 키로 보낸다. 응답이 끊겼거나 서버 오류면 같은 키를 쓴다.
      if (err.status >= 400 && err.status < 500) idempotencyKey = null
      if (err.status === 403) {
        handlers.onForbidden()
        return
      }
      fieldErrors.value = fieldErrorMap(err.fieldErrors)
      const loose = err.fieldErrors.filter((f) => !['task', 'budgetMinutes'].includes(f.field))
      formError.value =
        err.status === 400 && err.fieldErrors.length && loose.length === 0
          ? '입력한 내용을 확인해 주세요.'
          : [err.message, ...loose.map((f) => f.reason)].join(' ')
    } finally {
      submitting.value = false
    }
  }

  return { form, fieldErrors, formError, submitting, accepted, changed, accept }
}
