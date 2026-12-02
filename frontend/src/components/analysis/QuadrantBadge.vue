<script setup>
import { computed } from 'vue'
import { quadrantOf } from '@/api/analyses'

// 4분면 이름 배지. quadrant 가 없으면 "보류"로 보여 준다.
const props = defineProps({
  quadrant: { type: String, default: null },
})

const view = computed(() => quadrantOf(props.quadrant) ?? { label: '보류', tone: 'muted' })
</script>

<template>
  <span class="badge" :class="`badge--${view.tone}`">{{ view.label }}</span>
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

.badge--neutral,
.badge--muted {
  background: var(--color-neutral-100);
  color: var(--color-neutral-700);
}
</style>
