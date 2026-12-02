<script setup>
import { levelLabel } from '@/api/experiences'

// 역량 태그 칩 목록. tags: [{ competencyId, name, level }]
defineProps({
  tags: { type: Array, default: () => [] },
})
</script>

<template>
  <ul v-if="tags.length" class="tags" aria-label="역량 태그">
    <li v-for="tag in tags" :key="tag.competencyId" class="tag">
      <span class="tag__name">{{ tag.name }}</span>
      <span class="tag__level">{{ levelLabel(tag.level) }}</span>
    </li>
  </ul>
</template>

<style scoped>
.tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-1) var(--space-3);
  background: var(--color-primary-50);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
}

.tag__name {
  color: var(--color-primary-700);
  font-weight: var(--font-weight-medium);
}

.tag__level {
  color: var(--color-text-muted);
  font-size: var(--font-size-xs);
}
</style>
