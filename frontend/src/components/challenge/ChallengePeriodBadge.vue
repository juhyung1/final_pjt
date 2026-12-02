<script setup>
import { computed } from 'vue'
import { periodLabel } from '@/api/challenges'

// 기간 상태 배지(진행 중·시작 전·끝남). 서버가 계산한 period 값을 그대로 쓴다. 색과 함께 글자도 보여 준다.
const props = defineProps({
  period: { type: String, required: true },
})

const tone = computed(
  () => ({ ONGOING: 'primary', UPCOMING: 'warning' })[props.period] ?? 'neutral',
)
</script>

<template>
  <span class="badge" :class="`badge--${tone}`">{{ periodLabel(period) }}</span>
</template>

<style scoped>
.badge {
  display: inline-block;
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-base);
  white-space: nowrap;
}

.badge--neutral {
  background: var(--color-neutral-100);
  color: var(--color-neutral-700);
}

.badge--primary {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.badge--warning {
  background: var(--color-warning-50);
  color: var(--color-warning-600);
}
</style>
