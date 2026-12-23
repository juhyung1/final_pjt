<script setup lang="ts">
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import { RETRO_ACTUAL_MAX, RETRO_DIFFICULTY_MAX } from '@/api/experiments'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseStickyActions from '@/components/common/BaseStickyActions.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import { AI_INPUT_NOTICE } from '@/utils/aiInputNotice'
import type { RetroFormValues } from '@/features/experiment/types/view'
import { submitOnShortcut } from '@/utils/formShortcut'
import RetroLinkFields from './RetroLinkFields.vue'
import RetryIntentInput from './RetryIntentInput.vue'

// S-15 회고 폼 카드(12/23: 칸 높이를 줄이고 저장 버튼은 오른쪽 아래). 값은 v-model 로 부모(useExperimentRetro)의 form 을 그대로 고친다.
// conflict 는 저장하려는데 이미 진행 중이 아니라고 한 경우(409), formError 는 그 밖의 오류 한 줄이다.
// 저장이 끝나면(saved) 입력칸을 잠가 두고 오른쪽에 코칭이 열린다. 결과물 링크는 여러 개 적을 수 있고(RetroLinkFields) 서버에는 첫 링크만 저장된다.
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
defineEmits<{
  (e: 'submit'): void
  (e: 'edit', field: string): void
  (e: 'blur', field: string): void
}>()
const form = defineModel<RetroFormValues>({ required: true })
</script>

<template>
  <form
    class="flex min-w-0 flex-col gap-4 rounded-lg border border-line-card bg-surface p-5"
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
      rows="2"
      class="min-h-18 text-sm"
      placeholder="실제로 한 일을 적어 주세요 (여러 줄)"
      :hint="AI_INPUT_NOTICE"
      :maxlength="RETRO_ACTUAL_MAX"
      :error="fieldErrors.actual"
      :disabled="saving || saved"
      :counter="RETRO_ACTUAL_MAX"
      @input="$emit('edit', 'actual')"
      @blur="$emit('blur', 'actual')"
      @keydown="submitOnShortcut"
    />
    <RetroLinkFields
      v-model="form"
      :field-errors="fieldErrors"
      :disabled="saving || saved"
      @edit="$emit('edit', $event)"
      @blur="$emit('blur', $event)"
    />
    <BaseTextarea
      v-model="form.difficulty"
      label="어려웠던 점"
      rows="2"
      class="min-h-18 text-sm"
      placeholder="예: 예외 응답 형식을 정하는 게 어려웠어요"
      :maxlength="RETRO_DIFFICULTY_MAX"
      :error="fieldErrors.difficulty"
      :disabled="saving || saved"
      :counter="RETRO_DIFFICULTY_MAX"
      @input="$emit('edit', 'difficulty')"
      @blur="$emit('blur', 'difficulty')"
      @keydown="submitOnShortcut"
    />
    <RetryIntentInput
      v-model="form.retryIntent"
      :error="fieldErrors.retryIntent"
      :disabled="saving || saved"
    />

    <BaseStickyActions>
      <!-- 저장하면 AI 코칭을 요청한다. 저장 뒤에는 코칭 카드가 같은 안내를 보인다 -->
      <AiQuotaNotice v-if="!saved" class="self-center" />
      <BaseButton
        type="submit"
        class="max-md:w-full"
        :loading="saving"
        loading-text="저장 중…"
        :success="saved"
        success-text="저장됨"
        :disabled="!!conflict || saved"
      >
        저장하고 완료하기
      </BaseButton>
    </BaseStickyActions>
  </form>
</template>
