<script setup>
import { computed } from 'vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'

// useAiJob 의 status 를 받아 요청 중 / 완료 / 실패·재시도 / 시간 초과를 보여 준다.
// 실패·시간 초과일 때는 slot(기본 문구: 규칙 점수는 그대로 보여 준다)을 함께 보여 준다.
const props = defineProps({
  status: { type: String, required: true }, // idle | pending | running | succeeded | failed | timeout
  error: { type: Object, default: null },
})

defineEmits(['retry'])

const view = computed(() => {
  switch (props.status) {
    case 'pending':
      return { tone: 'info', text: 'AI에 요청하고 있어요.', busy: true }
    case 'running':
      return { tone: 'info', text: 'AI가 분석하는 중이에요. 잠시만 기다려 주세요.', busy: true }
    case 'succeeded':
      return { tone: 'success', text: 'AI 분석이 끝났어요.' }
    case 'failed':
      return { tone: 'danger', text: props.error?.message || 'AI 분석에 실패했어요.', retry: true }
    case 'timeout':
      return { tone: 'warning', text: '시간이 너무 오래 걸려요. 다시 시도해 볼까요?', retry: true }
    default:
      return null
  }
})
</script>

<template>
  <div v-if="view" class="ai-status" :class="`ai-status--${view.tone}`" role="status">
    <div class="ai-status__row">
      <BaseSpinner v-if="view.busy" size="sm" label="AI 처리 중" />
      <span class="ai-status__text">{{ view.text }}</span>
      <BaseButton v-if="view.retry" size="sm" variant="secondary" @click="$emit('retry')">
        다시 시도
      </BaseButton>
    </div>
    <p v-if="view.retry" class="ai-status__note">
      <slot>AI 분석이 안 돼도 규칙 점수는 그대로 보여 드려요.</slot>
    </p>
  </div>
</template>

<style scoped>
.ai-status {
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  border: 1px solid transparent;
}

.ai-status__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.ai-status__text {
  flex: 1 1 auto;
}

.ai-status__note {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.ai-status--info {
  background: var(--color-primary-50);
  border-color: var(--color-primary-100);
}

.ai-status--success {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.ai-status--warning {
  background: var(--color-warning-50);
  color: var(--color-warning-600);
}

.ai-status--danger {
  background: var(--color-danger-50);
  color: var(--color-danger-600);
}
</style>
