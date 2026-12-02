<script setup>
import { computed, reactive, ref, useId, watch } from 'vue'
import { fieldErrorMap, toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import {
  BUDGET_MAX,
  BUDGET_MIN,
  createExperiment,
  TASK_MAX,
  TEXT_MAX,
  updateExperiment,
  validatePlan,
} from '@/api/experiments'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseModal from '@/components/base/BaseModal.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'

// 실험 계획 입력 모달. 직접 작성(S-13, POST /experiments)과 계획 수정(S-14, PATCH /experiments/{id})이 같이 쓴다.
// 수정할 때는 직무를 바꿀 수 없다. 저장하면 saved 로 서버가 돌려준 실험을 알린다.
const open = defineModel({ type: Boolean, default: false })

const props = defineProps({
  // 수정할 실험. 없으면 새로 작성한다.
  experiment: { type: Object, default: null },
  // 새로 작성할 때 미리 골라 둘 직무 id
  defaultJobRoleId: { type: [Number, String], default: null },
})

const emit = defineEmits(['saved', 'conflict'])

const formId = useId()
const isEdit = computed(() => props.experiment !== null)

const form = reactive({
  jobRoleId: '',
  task: '',
  budgetMinutes: '60',
  expectedOutput: '',
  criterion: '',
})
const fieldErrors = ref({})
const formError = ref('')
const formRequestId = ref(null)
const submitting = ref(false)

const jobRoles = ref([])
const jobRolesError = ref('')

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
  const e = props.experiment
  form.jobRoleId = e ? String(e.jobRoleId ?? '') : String(props.defaultJobRoleId ?? '')
  form.task = e?.task ?? ''
  form.budgetMinutes = String(e?.budgetMinutes ?? 60)
  form.expectedOutput = e?.expectedOutput ?? ''
  form.criterion = e?.criterion ?? ''
  fieldErrors.value = {}
  formError.value = ''
  formRequestId.value = null
  if (!isEdit.value && jobRoles.value.length === 0) loadJobRoles()
})

function buildPayload() {
  const payload = {
    task: form.task.trim(),
    budgetMinutes: form.budgetMinutes === '' ? '' : Number(form.budgetMinutes),
    expectedOutput: form.expectedOutput.trim(),
    criterion: form.criterion.trim(),
  }
  if (!isEdit.value) payload.jobRoleId = form.jobRoleId === '' ? null : Number(form.jobRoleId)
  return payload
}

// 입력칸에 붙지 않는 오류 문구는 폼 위 한 줄로 모은다.
const KNOWN_FIELDS = ['jobRoleId', 'task', 'budgetMinutes', 'expectedOutput', 'criterion']
function applyFieldErrors(list) {
  fieldErrors.value = fieldErrorMap(list)
  return list.filter((f) => !KNOWN_FIELDS.includes(f.field)).map((f) => f.reason)
}

async function onSubmit() {
  if (submitting.value) return
  formError.value = ''
  formRequestId.value = null
  const payload = buildPayload()
  const problems = validatePlan(payload, { requireJobRole: !isEdit.value })
  if (problems.length) {
    applyFieldErrors(problems)
    formError.value = '입력한 내용을 확인해 주세요.'
    return
  }
  fieldErrors.value = {}

  submitting.value = true
  try {
    const saved = isEdit.value
      ? await updateExperiment(props.experiment.id, payload)
      : await createExperiment(payload)
    emit('saved', saved)
    open.value = false
  } catch (e) {
    const err = toApiError(e)
    formRequestId.value = err.requestId
    if (err.status === 409 || err.status === 404) {
      // 다른 곳에서 상태가 바뀌었거나 이미 지워졌다. 화면이 다시 불러오도록 알린다.
      formError.value = err.message
      emit('conflict', err)
      return
    }
    const loose = applyFieldErrors(err.fieldErrors)
    formError.value =
      err.status === 400 && err.fieldErrors.length && loose.length === 0
        ? '입력한 내용을 확인해 주세요.'
        : [err.message, ...loose].join(' ')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseModal
    v-model="open"
    :title="isEdit ? '실험 계획 수정' : '실험 직접 작성'"
    :close-on-backdrop="!submitting"
  >
    <form :id="formId" class="form" novalidate @submit.prevent="onSubmit">
      <div v-if="formError" class="form__error" role="alert">
        <p>{{ formError }}</p>
        <p v-if="formRequestId" class="form__request-id">문의 번호 {{ formRequestId }}</p>
      </div>

      <BaseSelect
        v-if="!isEdit"
        v-model="form.jobRoleId"
        label="직무"
        required
        :error="fieldErrors.jobRoleId || jobRolesError"
      >
        <option value="">직무를 골라 주세요</option>
        <option v-for="role in jobRoles" :key="role.id" :value="String(role.id)">
          {{ role.name }}
        </option>
      </BaseSelect>
      <p v-else class="form__fixed">
        <span class="form__fixed-label">직무</span>
        {{ experiment.jobRoleName }}
      </p>

      <BaseTextarea
        v-model="form.task"
        label="할 일"
        required
        rows="3"
        :maxlength="TASK_MAX"
        :error="fieldErrors.task"
        hint="한 번에 끝낼 수 있게 작게 적어 보세요."
      />
      <BaseInput
        v-model="form.budgetMinutes"
        label="시간(분)"
        type="number"
        inputmode="numeric"
        required
        :min="BUDGET_MIN"
        :max="BUDGET_MAX"
        step="5"
        :error="fieldErrors.budgetMinutes"
      />
      <BaseInput
        v-model="form.expectedOutput"
        label="기대 결과물"
        :maxlength="TEXT_MAX"
        :error="fieldErrors.expectedOutput"
        hint="예: 동작하는 API 1개"
      />
      <BaseInput
        v-model="form.criterion"
        label="판단 기준"
        :maxlength="TEXT_MAX"
        :error="fieldErrors.criterion"
        hint="무엇이 되면 해냈다고 볼지 적어요."
      />
    </form>

    <template #footer>
      <BaseButton variant="secondary" :disabled="submitting" @click="open = false">취소</BaseButton>
      <BaseButton type="submit" :form="formId" :loading="submitting">
        {{ isEdit ? '수정하기' : '저장하기' }}
      </BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.form__error {
  padding: var(--space-3);
  background: var(--color-danger-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

.form__request-id {
  font-size: var(--font-size-xs);
}

.form__fixed {
  display: flex;
  gap: var(--space-3);
  font-size: var(--font-size-sm);
}

.form__fixed-label {
  color: var(--color-text-muted);
}
</style>
