<script setup lang="ts">
import { ref } from 'vue'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'

// 챌린지 등록 폼의 '이미지' 칸: 작은 미리보기 옆에 "파일 고르기"와 "AI로 만들기"를 나란히 둔다(12/23 사용자 결정).
// 상태는 useChallengeImage 가 갖고 여기서는 보여 주고 알리기만 한다.
interface Props {
  preview: string
  /** 지금 이미지가 AI 가 만든 것인지 */
  isDrawn: boolean
  error: string
  status: string
  isGenerating: boolean
  disabled?: boolean
}
const { preview, isDrawn, error, status, isGenerating, disabled = false } = defineProps<Props>()
const emit = defineEmits<{
  (e: 'pick', file: File | null): void
  (e: 'clear'): void
  (e: 'generate'): void
}>()

const fileInput = ref<HTMLInputElement | null>(null)

function onChange(event: Event) {
  if (!(event.target instanceof HTMLInputElement)) return
  emit('pick', event.target.files?.[0] ?? null)
  // 고른 파일은 부모가 기억한다. 값을 비워 두어야 뺀 뒤에 같은 파일을 다시 골라도 change 가 온다.
  event.target.value = ''
}
</script>

<template>
  <div class="flex flex-col gap-2" role="group" aria-labelledby="challenge-image-label">
    <span id="challenge-image-label" class="text-sm font-semibold text-text">이미지</span>
    <div class="flex flex-wrap items-start gap-4">
      <div
        class="flex h-25 w-37.5 flex-none items-center justify-center overflow-hidden rounded-md bg-primary-50 text-xs font-semibold text-primary-600"
      >
        <BaseSpinner v-if="isGenerating" label="이미지를 만드는 중" />
        <img
          v-else-if="preview"
          class="size-full object-cover"
          :src="preview"
          alt="이미지 미리보기"
        />
        <span v-else>미리보기</span>
      </div>

      <!-- 버튼 두 개가 들어갈 폭이 안 남으면 미리보기 아래로 내려간다(360 화면) -->
      <div class="flex min-w-60 flex-1 flex-col items-start gap-2">
        <input
          ref="fileInput"
          class="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          tabindex="-1"
          aria-label="챌린지 이미지 파일"
          :aria-invalid="error ? 'true' : undefined"
          aria-describedby="challenge-image-hint"
          @change="onChange"
        />
        <div class="flex flex-wrap items-center gap-2">
          <BaseButton
            variant="secondary"
            size="sm"
            :disabled="disabled"
            @click="fileInput?.click()"
          >
            파일 고르기
          </BaseButton>
          <BaseButton
            variant="secondary"
            size="sm"
            :loading="isGenerating"
            loading-text="만드는 중…"
            :disabled="disabled"
            @click="emit('generate')"
          >
            {{ isDrawn ? '다시 만들기' : 'AI로 만들기' }}
          </BaseButton>
          <BaseTextButton
            v-if="preview && !isGenerating"
            size="sm"
            tone="muted"
            class="px-1"
            @click="emit('clear')"
            >이미지 빼기</BaseTextButton
          >
        </div>
        <p id="challenge-image-hint" class="text-xs text-text-muted">
          파일은 jpg·png·webp, 5MB 이하예요. AI는 제목·설명·직무를 보고 그리고 15초쯤 걸려요.
          <AiQuotaNotice />
        </p>
      </div>
    </div>
    <p class="sr-only" aria-live="polite">{{ status }}</p>
    <p v-if="error" class="text-xs text-danger-600" role="alert">{{ error }}</p>
  </div>
</template>
