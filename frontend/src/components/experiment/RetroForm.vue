<script setup lang="ts">
import { RETRO_ACTUAL_MAX, RETRO_DIFFICULTY_MAX, RETRO_LINK_MAX } from '@/api/experiments'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import type { RetroFormValues } from '@/features/experiment/types/view'
import RetryIntentInput from './RetryIntentInput.vue'

// S-15 회고 폼 카드(Figma "회고 폼": 안쪽 여백 24·간격 20). 값은 v-model 로 부모(useExperimentRetro)의 form 을 그대로 고친다.
// conflict 는 저장하려는데 이미 진행 중이 아니라고 한 경우(409), formError 는 그 밖의 오류 한 줄이다.
// 저장이 끝나면(saved) 입력칸을 잠가 두고 오른쪽에 코칭이 열린다. 결과물 링크는 서버가 한 개만 받아서 입력칸이 하나다("+ 링크 추가"는 백엔드 필요).
interface Props {
  experimentId: string
  fieldErrors: Record<string, string>
  formError?: string
  conflict?: string
  requestId?: string | null
  saving?: boolean
  saved?: boolean
}

const {
  experimentId,
  formError = '',
  conflict = '',
  requestId = null,
  saving = false,
  saved = false,
} = defineProps<Props>()
defineEmits<{ (e: 'submit'): void; (e: 'edit', field: string): void }>()
const form = defineModel<RetroFormValues>({ required: true })
</script>

<template>
  <form
    class="flex min-w-0 flex-col gap-5 rounded-lg border border-line-card bg-surface p-6"
    novalidate
    @submit.prevent="$emit('submit')"
  >
    <div
      v-if="conflict"
      class="rounded-row border border-danger-line bg-danger-50 p-3 text-sm text-danger-ink"
      role="alert"
    >
      <p>{{ conflict }}</p>
      <p>
        <RouterLink
          class="text-primary-600"
          :to="{ name: 'ExperimentDetail', params: { id: experimentId } }"
        >
          실험 상세에서 상태 확인하기
        </RouterLink>
      </p>
    </div>
    <div
      v-else-if="formError"
      class="rounded-row border border-danger-line bg-danger-50 p-3 text-sm text-danger-ink"
      role="alert"
    >
      <p>{{ formError }}</p>
      <p v-if="requestId" class="text-xs">문의 번호 {{ requestId }}</p>
    </div>

    <BaseTextarea
      v-model="form.actual"
      label="실제로 한 일"
      required
      rows="3"
      class="min-h-24"
      placeholder="실제로 한 일을 적어 주세요 (여러 줄)"
      :maxlength="RETRO_ACTUAL_MAX"
      :error="fieldErrors.actual"
      :disabled="saving || saved"
      @input="$emit('edit', 'actual')"
    />
    <BaseInput
      v-model="form.outputLink"
      label="결과물 링크"
      type="url"
      inputmode="url"
      placeholder="https://"
      :maxlength="RETRO_LINK_MAX"
      :error="fieldErrors.outputLink"
      :disabled="saving || saved"
      @input="$emit('edit', 'outputLink')"
    />
    <BaseTextarea
      v-model="form.difficulty"
      label="어려웠던 점"
      rows="3"
      class="min-h-24"
      placeholder="예: 예외 응답 형식을 정하는 게 어려웠어요"
      :maxlength="RETRO_DIFFICULTY_MAX"
      :error="fieldErrors.difficulty"
      :disabled="saving || saved"
      @input="$emit('edit', 'difficulty')"
    />
    <RetryIntentInput
      v-model="form.retryIntent"
      :error="fieldErrors.retryIntent"
      :disabled="saving || saved"
    />

    <BaseButton type="submit" size="frame" block :loading="saving" :disabled="!!conflict || saved">
      저장하고 완료하기
    </BaseButton>
  </form>
</template>
