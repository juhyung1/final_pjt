<script setup lang="ts">
import { RETRO_ACTUAL_MAX, RETRO_DIFFICULTY_MAX, RETRO_LINK_MAX } from '@/api/experiments'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { RetroFormValues } from '@/features/experiment/types/view'
import RetryIntentInput from './RetryIntentInput.vue'

// S-15 회고 입력 폼. 값은 v-model 로 부모(useExperimentRetro)의 form 을 그대로 고친다.
// conflict 는 저장하려는데 이미 진행 중이 아니라고 한 경우(409), formError 는 그 밖의 오류 한 줄이다.
interface Props {
  experimentId: string
  fieldErrors: Record<string, string>
  formError?: string
  conflict?: string
  requestId?: string | null
  saving?: boolean
}

const {
  experimentId,
  formError = '',
  conflict = '',
  requestId = null,
  saving = false,
} = defineProps<Props>()
defineEmits<{ (e: 'submit'): void; (e: 'cancel'): void; (e: 'edit', field: string): void }>()
const form = defineModel<RetroFormValues>({ required: true })
</script>

<template>
  <form class="flex flex-col gap-4" novalidate @submit.prevent="$emit('submit')">
    <div
      v-if="conflict"
      class="rounded-row border border-danger-line bg-white p-3 text-body-sm text-danger-ink"
      role="alert"
    >
      <p>{{ conflict }}</p>
      <p>
        <RouterLink
          class="text-primary"
          :to="{ name: 'ExperimentDetail', params: { id: experimentId } }"
        >
          실험 상세에서 상태 확인하기
        </RouterLink>
      </p>
    </div>
    <div
      v-else-if="formError"
      class="rounded-row border border-danger-line bg-white p-3 text-body-sm text-danger-ink"
      role="alert"
    >
      <p>{{ formError }}</p>
      <p v-if="requestId" class="text-caption">문의 번호 {{ requestId }}</p>
    </div>

    <BaseTextarea
      v-model="form.actual"
      label="실제로 한 일"
      required
      rows="5"
      :maxlength="RETRO_ACTUAL_MAX"
      :error="fieldErrors.actual"
      :disabled="saving"
      @input="$emit('edit', 'actual')"
    />
    <BaseInput
      v-model="form.outputLink"
      label="결과물 링크 (선택)"
      type="url"
      inputmode="url"
      placeholder="https://"
      :maxlength="RETRO_LINK_MAX"
      :error="fieldErrors.outputLink"
      :disabled="saving"
      @input="$emit('edit', 'outputLink')"
    />
    <BaseTextarea
      v-model="form.difficulty"
      label="어려웠던 점 (선택)"
      rows="3"
      :maxlength="RETRO_DIFFICULTY_MAX"
      :error="fieldErrors.difficulty"
      :disabled="saving"
      @input="$emit('edit', 'difficulty')"
    />
    <RetryIntentInput
      v-model="form.retryIntent"
      :error="fieldErrors.retryIntent"
      :disabled="saving"
    />

    <div class="flex flex-wrap justify-end gap-2">
      <BaseButton variant="secondary" :disabled="saving" @click="$emit('cancel')">취소</BaseButton>
      <BaseButton type="submit" :loading="saving" :disabled="!!conflict"
        >저장하고 완료하기</BaseButton
      >
    </div>
  </form>
</template>
