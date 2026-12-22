<script setup lang="ts">
import { reasonLabel } from '@/api/experiences'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import type { Checkin } from '@/types/experience'
import { cn } from '@/utils/cn'
import { formatMonthDay } from '@/utils/formatDate'

// S-08 체크아웃 한 건: 날짜·계기, 점수 요약, 어려웠던 이유와 수정·삭제 버튼.
interface Props {
  checkin: Checkin
  isNew?: boolean // 방금 만든 체크아웃이면 바탕이 1초 동안 연한 파랑에서 돌아온다
}

const { checkin, isNew = false } = defineProps<Props>()
defineEmits<{ (e: 'edit'): void; (e: 'delete'): void }>()

// "몰입 4 · 다시 하고 싶은 정도 5" 처럼 값이 있는 점수만 이어 붙인다.
function scoreSummary(): string {
  const parts: string[] = []
  if (checkin.immersion != null) parts.push(`몰입 ${checkin.immersion}`)
  if (checkin.retryIntent != null) parts.push(`다시 하고 싶은 정도 ${checkin.retryIntent}`)
  return parts.join(' · ')
}
</script>

<template>
  <li
    :class="
      cn('flex flex-col gap-2 rounded-row bg-surface-soft p-3.5', isNew && 'animate-highlight')
    "
  >
    <div class="flex items-center gap-2">
      <time class="text-label font-bold text-primary-800" :datetime="checkin.doneDate">
        {{ formatMonthDay(checkin.doneDate) }}
      </time>
      <BaseChip tone="neutral">{{ reasonLabel(checkin.reason) }}</BaseChip>
      <span class="ml-auto flex gap-3">
        <BaseTextButton size="sm" @click="$emit('edit')">수정</BaseTextButton>
        <BaseTextButton tone="danger" size="sm" @click="$emit('delete')">삭제</BaseTextButton>
      </span>
    </div>
    <p v-if="scoreSummary()" class="text-label text-ink">{{ scoreSummary() }}</p>
    <p v-if="checkin.difficulty" class="text-xs text-ink-soft">
      어려웠던 이유: {{ checkin.difficulty }}
    </p>
  </li>
</template>
