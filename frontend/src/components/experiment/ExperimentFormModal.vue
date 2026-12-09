<script setup lang="ts">
import { computed, useId } from 'vue'
import { BUDGET_MAX, BUDGET_MIN, TASK_MAX, TEXT_MAX } from '@/api/experiments'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseModal from '@/components/common/BaseModal.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import { useExperimentForm } from '@/features/experiment/composables/useExperimentForm'
import type { ApiError } from '@/types/api'
import { submitOnShortcut } from '@/utils/formShortcut'
import type { Experiment } from '@/types/experiment'

// 실험 계획 입력 모달. 직접 작성(S-13)과 계획 수정(S-14)이 같이 쓴다. 입력값·검사·저장은 useExperimentForm 이 맡는다.
// 수정할 때는 직무를 바꿀 수 없다. 저장하면 saved 로 서버가 돌려준 실험을 알린다.
interface Props {
  /** 수정할 실험. 없으면 새로 작성한다. */
  experiment?: Experiment | null
  /** 새로 작성할 때 미리 골라 둘 직무 id */
  defaultJobRoleId?: number | string | null
}

const props = withDefaults(defineProps<Props>(), { experiment: null, defaultJobRoleId: null })
const emit = defineEmits<{
  (e: 'saved', experiment: Experiment): void
  (e: 'conflict', error: ApiError): void
}>()
const open = defineModel<boolean>({ default: false })

const formId = useId()
const isEdit = computed(() => props.experiment !== null)

const {
  form,
  fieldErrors,
  formError,
  formRequestId,
  submitting,
  jobRoles,
  jobRolesError,
  onBlur,
  submit,
} = useExperimentForm(
  open,
  () => ({ experiment: props.experiment, defaultJobRoleId: props.defaultJobRoleId }),
  {
    onSaved: (saved) => {
      emit('saved', saved)
      open.value = false
    },
    onConflict: (error) => emit('conflict', error),
  },
)
</script>

<template>
  <BaseModal
    v-model="open"
    :title="isEdit ? '실험 계획 수정' : '직접 작성하기'"
    :close-on-backdrop="!submitting"
  >
    <form :id="formId" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
      <div
        v-if="formError"
        class="rounded-row border border-danger-line bg-white p-3 text-sm text-danger-ink"
        role="alert"
      >
        <p>{{ formError }}</p>
        <p v-if="formRequestId" class="text-xs">문의 번호 {{ formRequestId }}</p>
      </div>

      <BaseSelect
        v-if="!isEdit"
        v-model="form.jobRoleId"
        label="직무"
        required
        :error="fieldErrors.jobRoleId || jobRolesError"
        @blur="onBlur('jobRoleId')"
      >
        <option value="">직무를 골라 주세요</option>
        <option v-for="role in jobRoles" :key="role.id" :value="String(role.id)">
          {{ role.name }}
        </option>
      </BaseSelect>
      <p v-else class="flex gap-3 text-sm">
        <span class="text-ink-muted">직무</span>
        {{ experiment?.jobRoleName }}
      </p>

      <BaseTextarea
        v-model="form.task"
        label="할 일"
        required
        rows="3"
        :maxlength="TASK_MAX"
        :counter="TASK_MAX"
        :error="fieldErrors.task"
        hint="한 번에 끝낼 수 있게 작게 적어 보세요."
        @blur="onBlur('task')"
        @keydown="submitOnShortcut"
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
        @blur="onBlur('budgetMinutes')"
      />
      <BaseInput
        v-model="form.expectedOutput"
        label="기대 결과물"
        :maxlength="TEXT_MAX"
        :error="fieldErrors.expectedOutput"
        @blur="onBlur('expectedOutput')"
        hint="예: 동작하는 API 1개"
      />
      <BaseInput
        v-model="form.criterion"
        label="성공 기준"
        :maxlength="TEXT_MAX"
        :error="fieldErrors.criterion"
        @blur="onBlur('criterion')"
        hint="어떤 모습이면 해냈다고 볼지 적어요."
      />
    </form>

    <template #footer>
      <BaseButton variant="secondary" :disabled="submitting" @click="open = false">취소</BaseButton>
      <BaseButton type="submit" :form="formId" :loading="submitting" loading-text="저장 중…">
        {{ isEdit ? '수정하기' : '저장하기' }}
      </BaseButton>
    </template>
  </BaseModal>
</template>
