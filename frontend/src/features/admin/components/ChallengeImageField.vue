<script setup lang="ts">
import { ref } from 'vue'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSegmentedControl from '@/components/common/BaseSegmentedControl.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import { IMAGE_MODE_OPTIONS } from '@/features/admin/challengeImage'
import { cn } from '@/utils/cn'
import type { ImageMode } from '@/types/challenge'

// 챌린지 등록 폼의 '이미지' 칸. 상태는 useChallengeImage 가 갖고 여기서는 보여 주고 알리기만 한다.
interface Props {
  preview: string
  error: string
  status: string
  isGenerating: boolean
  disabled?: boolean
}
const { preview, error, status, isGenerating, disabled = false } = defineProps<Props>()
const mode = defineModel<ImageMode>('mode', { required: true })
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
    <BaseSegmentedControl
      :options="IMAGE_MODE_OPTIONS"
      :model-value="mode"
      label="이미지 넣는 방법"
      @select="mode = $event"
    />
    <div :class="cn('flex items-start gap-4', mode === 'ai' ? 'flex-col' : 'flex-wrap')">
      <div
        :class="
          cn(
            'flex flex-none items-center justify-center overflow-hidden rounded-md bg-primary-50 text-xs font-semibold text-primary-600',
            mode === 'ai' ? 'aspect-3/2 w-full max-w-sm' : 'h-25 w-40',
          )
        "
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

      <!-- 버튼 두 개가 들어갈 폭(min-w-48)이 안 남으면 미리보기 아래로 내려간다(360 화면) -->
      <div v-if="mode === 'upload'" class="flex min-w-48 flex-1 flex-col items-start gap-2">
        <input
          ref="fileInput"
          class="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="챌린지 이미지 파일"
          :aria-invalid="error ? 'true' : undefined"
          aria-describedby="challenge-image-hint"
          @change="onChange"
        />
        <div class="flex gap-2">
          <BaseButton variant="secondary" size="sm" @click="fileInput?.click()">
            파일 고르기
          </BaseButton>
          <BaseButton v-if="preview" variant="ghost" size="sm" @click="emit('clear')">
            이미지 빼기
          </BaseButton>
        </div>
        <p id="challenge-image-hint" class="text-xs text-text-muted">
          jpg·png·webp, 5MB 이하 · 고르는 즉시 형식·크기를 검사해요
        </p>
      </div>

      <div v-else class="flex flex-col items-start gap-2">
        <div class="flex gap-2">
          <BaseButton
            variant="secondary"
            size="sm"
            :loading="isGenerating"
            loading-text="만드는 중…"
            :disabled="disabled"
            @click="emit('generate')"
          >
            {{ preview ? '다시 만들기' : '이미지 만들기' }}
          </BaseButton>
          <BaseButton
            v-if="preview && !isGenerating"
            variant="ghost"
            size="sm"
            @click="emit('clear')"
          >
            이미지 빼기
          </BaseButton>
        </div>
        <p class="text-xs text-text-muted">
          제목·설명·직무를 보고 그려요. 15초쯤 걸려요.
          <AiQuotaNotice />
        </p>
      </div>
    </div>
    <p class="sr-only" aria-live="polite">{{ status }}</p>
    <p v-if="error" class="text-xs text-danger-600" role="alert">{{ error }}</p>
  </div>
</template>
