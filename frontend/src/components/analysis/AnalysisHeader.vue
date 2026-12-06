<script setup lang="ts">
import { computed } from 'vue'
import { statusOf } from '@/api/analyses'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { Analysis } from '@/types/analysis'
import { chipToneOf } from '@/utils/analysisTone'

// S-10 제목 줄: 분석 기간·상태 배지, 카드 만들기·멘토에게 공유·다시 분석 버튼.
interface Props {
  analysis: Analysis | null
  running: boolean
}

const { analysis } = defineProps<Props>()
defineEmits<{ (e: 'role-card'): void; (e: 'share'): void; (e: 'rerun'): void }>()

const status = computed(() => (analysis ? statusOf(analysis.status) : null))
</script>

<template>
  <header class="flex flex-wrap items-start justify-between gap-3">
    <div class="flex min-w-0 flex-col gap-1.5">
      <h1 class="font-heading text-display font-bold text-ink">직무 분석</h1>
      <p
        v-if="analysis && status"
        class="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-soft"
      >
        <span>
          기간
          <time :datetime="analysis.periodStart">{{ analysis.periodStart }}</time>
          ~
          <time :datetime="analysis.periodEnd">{{ analysis.periodEnd }}</time>
        </span>
        <BaseChip :tone="chipToneOf(status.tone)">{{ status.label }}</BaseChip>
      </p>
    </div>
    <div class="flex flex-wrap gap-2">
      <BaseButton variant="secondary" :to="{ name: 'AnalysisProgress' }">진행 기록</BaseButton>
      <template v-if="analysis">
        <BaseButton variant="secondary" @click="$emit('role-card')">카드 만들기</BaseButton>
        <BaseButton variant="secondary" @click="$emit('share')">멘토에게 공유</BaseButton>
        <BaseButton variant="secondary" :loading="running" @click="$emit('rerun')">
          다시 분석
        </BaseButton>
      </template>
    </div>
  </header>
</template>
