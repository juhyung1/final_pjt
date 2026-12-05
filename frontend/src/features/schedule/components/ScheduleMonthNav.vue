<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import { monthLabel } from '@/api/schedules'

// 보는 달 이동: 이전 달·다음 달·이번 달. 서버가 받는 범위(2000-01~2100-12) 밖으로는 못 넘긴다(canPrev·canNext).
interface Props {
  month: string
  isThisMonth: boolean
  canPrev: boolean
  canNext: boolean
}

const { month, isThisMonth, canPrev, canNext } = defineProps<Props>()
defineEmits<{ (e: 'move', delta: number): void; (e: 'today'): void }>()
</script>

<template>
  <nav class="flex flex-wrap items-center gap-x-3 gap-y-2" aria-label="달 이동">
    <BaseButton variant="secondary" size="sm" :disabled="!canPrev" @click="$emit('move', -1)">
      이전 달
    </BaseButton>
    <h2 class="font-heading text-title-md font-bold text-ink" aria-live="polite">
      {{ monthLabel(month) }}
    </h2>
    <BaseButton variant="secondary" size="sm" :disabled="!canNext" @click="$emit('move', 1)">
      다음 달
    </BaseButton>
    <BaseButton variant="ghost" size="sm" :disabled="isThisMonth" @click="$emit('today')">
      이번 달
    </BaseButton>
  </nav>
</template>
