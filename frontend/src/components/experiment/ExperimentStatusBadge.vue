<script setup>
import { computed } from 'vue'
import { statusInfo } from '@/api/experiments'

// 실험 상태 배지(계획·진행 중·완료·중단). 색만으로 구분하지 않고 글자도 함께 보여 준다.
const props = defineProps({
  status: { type: String, required: true },
})

const info = computed(() => statusInfo(props.status))
</script>

<template>
  <span class="badge" :class="`badge--${info.tone}`">{{ info.label }}</span>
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

.badge--success {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.badge--warning {
  background: var(--color-warning-50);
  color: var(--color-warning-600);
}
</style>
