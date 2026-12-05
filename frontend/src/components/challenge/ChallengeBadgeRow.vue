<script setup lang="ts">
import type { StreakBadge } from '@/types/challenge'
import { cn } from '@/utils/cn'

// S-27 기록 현황·S-26 카드의 배지(JL13). badges 는 api/challengeStreak.ts 의 summarizeStreak().badges.
// 색만으로 구분하지 않고 "획득"·"아직" 글자를 함께 보인다. 비주얼은 이후 디자인 단계에서 다듬는다.
interface Props {
  badges: StreakBadge[]
}

defineProps<Props>()
</script>

<template>
  <ul class="flex flex-wrap gap-2">
    <li
      v-for="badge in badges"
      :key="badge.key"
      :class="
        cn(
          'inline-flex min-w-0 flex-wrap items-baseline gap-1 rounded-full border px-3 py-1 text-body-sm',
          badge.earned
            ? 'border-success-ink bg-success-soft text-success-ink'
            : 'border-line bg-surface-soft text-ink-muted',
        )
      "
    >
      <span class="text-caption font-bold">{{ badge.earned ? '획득' : '아직' }}</span>
      <span class="font-medium">{{ badge.label }}</span>
      <span v-if="!badge.earned && badge.hint" class="text-caption">({{ badge.hint }})</span>
    </li>
  </ul>
</template>
