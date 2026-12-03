<script setup>
// S-27 기록 현황·S-26 카드의 배지(JL13). badges 는 challengeStreak.js 의 summarizeStreak().badges.
// 색만으로 구분하지 않고 "획득"·"아직" 글자를 함께 보인다. 비주얼은 이후 디자인 단계에서 다듬는다.
defineProps({
  badges: { type: Array, required: true },
})
</script>

<template>
  <ul class="badges">
    <li v-for="badge in badges" :key="badge.key" class="badge" :class="{ 'badge--earned': badge.earned }">
      <span class="badge__state">{{ badge.earned ? '획득' : '아직' }}</span>
      <span class="badge__name">{{ badge.label }}</span>
      <span v-if="!badge.earned && badge.hint" class="badge__hint">({{ badge.hint }})</span>
    </li>
  </ul>
</template>

<style scoped>
.badges {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.badge {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1);
  min-width: 0;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  background: var(--color-neutral-50);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.badge--earned {
  background: var(--color-success-50);
  border-color: var(--color-success-600);
  color: var(--color-success-600);
}

.badge__state {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
}

.badge__name {
  font-weight: var(--font-weight-medium);
}

.badge__hint {
  font-size: var(--font-size-xs);
}
</style>
