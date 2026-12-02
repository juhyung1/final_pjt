<script setup>
import { typeLabel } from '@/api/experiences'

defineProps({
  type: { type: String, required: true },
})
</script>

<template>
  <span class="badge">{{ typeLabel(type) }}</span>
</template>

<style scoped>
.badge {
  display: inline-block;
  padding: var(--space-1) var(--space-2);
  background: var(--color-neutral-100);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-neutral-700);
}
</style>
