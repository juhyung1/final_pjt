<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import type { AnalysisScore } from '@/types/analysis'
import { cn } from '@/utils/cn'
import QuadrantChart from './QuadrantChart.vue'
import ScoreTable from './ScoreTable.vue'

// S-10 "직무별 점수" 카드: 4분면 / 표 전환.
interface Props {
  scores: AnalysisScore[]
  view: 'chart' | 'table'
  selectedId?: number | null
}

defineProps<Props>()
defineEmits<{
  (e: 'update:view', value: 'chart' | 'table'): void
  (e: 'select', jobRoleId: number): void
}>()

const VIEWS = [
  { value: 'chart', label: '4분면' },
  { value: 'table', label: '표' },
] as const
</script>

<template>
  <BaseCard>
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="font-heading text-title-sm font-bold text-ink">직무별 점수</h2>
        <div
          class="inline-flex rounded-control bg-chip-neutral p-0.5"
          role="group"
          aria-label="보기 전환"
        >
          <button
            v-for="option in VIEWS"
            :key="option.value"
            type="button"
            :class="
              cn(
                'min-h-8 cursor-pointer rounded-control border-0 bg-transparent px-4 text-body-sm text-ink-soft',
                view === option.value && 'bg-white font-semibold text-ink',
              )
            "
            :aria-pressed="view === option.value"
            @click="$emit('update:view', option.value)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
    </template>

    <BaseEmpty v-if="scores.length === 0" message="이 분석에는 직무별 점수가 없어요." />
    <QuadrantChart
      v-else-if="view === 'chart'"
      :scores="scores"
      :selected-id="selectedId"
      @select="$emit('select', $event)"
    />
    <ScoreTable
      v-else
      :scores="scores"
      :selected-id="selectedId"
      @select="$emit('select', $event)"
    />
  </BaseCard>
</template>
