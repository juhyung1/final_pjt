<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import type { AiJobError, AiJobStatus } from '@/types/ai'
import { cn } from '@/utils/cn'

// useAiJob 의 status 를 받아 요청 중 / 완료 / 실패·재시도 / 시간 초과를 보여 준다.
// 실패·시간 초과일 때는 slot(기본 문구: 규칙 점수는 그대로 보여 준다)을 함께 보여 준다.
interface Props {
  status: AiJobStatus
  error?: AiJobError | null
}

const { status, error = null } = defineProps<Props>()

defineEmits<{ (e: 'retry'): void }>()

type Tone = 'info' | 'success' | 'warning' | 'danger'

interface View {
  tone: Tone
  text: string
  busy?: boolean
  retry?: boolean
}

const view = computed<View | null>(() => {
  switch (status) {
    case 'pending':
      return { tone: 'info', text: 'AI에 요청하고 있어요.', busy: true }
    case 'running':
      return { tone: 'info', text: 'AI가 분석하는 중이에요. 잠시만 기다려 주세요.', busy: true }
    case 'succeeded':
      return { tone: 'success', text: 'AI 분석이 끝났어요.' }
    case 'failed':
      return { tone: 'danger', text: error?.message || 'AI 분석에 실패했어요.', retry: true }
    case 'timeout':
      return { tone: 'warning', text: '시간이 너무 오래 걸려요. 다시 시도해 볼까요?', retry: true }
    default:
      return null
  }
})

// 연한 빨간 배경 토큰이 아직 없어 실패는 흰 배경에 테두리로 구분한다(확인 필요: danger-soft 토큰).
const TONE_CLASSES: Record<Tone, string> = {
  info: 'border-line-card bg-primary-soft text-ink',
  success: 'border-transparent bg-success-soft text-success-ink',
  warning: 'border-transparent bg-notice-soft text-notice-ink',
  danger: 'border-danger-line bg-white text-danger-ink',
}
</script>

<template>
  <div
    v-if="view"
    :class="cn('rounded-row border px-4 py-3 text-body-sm', TONE_CLASSES[view.tone])"
    role="status"
  >
    <div class="flex flex-wrap items-center gap-3">
      <BaseSpinner v-if="view.busy" size="sm" label="AI 처리 중" />
      <span class="flex-auto">{{ view.text }}</span>
      <BaseButton v-if="view.retry" size="sm" variant="secondary" @click="$emit('retry')">
        다시 시도
      </BaseButton>
    </div>
    <p v-if="view.retry" class="mt-2 text-label text-ink-muted">
      <slot>AI 분석이 안 돼도 규칙 점수는 그대로 보여 드려요.</slot>
    </p>
  </div>
</template>
