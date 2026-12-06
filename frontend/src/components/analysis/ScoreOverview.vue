<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import type { AnalysisScore } from '@/types/analysis'
import QuadrantChart from './QuadrantChart.vue'
import ScoreTable from './ScoreTable.vue'

// S-10 왼쪽 칸. 보기 전환(4분면 / 표)에서 고른 쪽 카드만 보인다(Figma 는 두 카드를 한 화면에 그려 두었다).
interface Props {
  scores: AnalysisScore[]
  view: 'chart' | 'table'
  selectedId?: number | null
}

defineProps<Props>()
defineEmits<{ (e: 'select', jobRoleId: number): void }>()
</script>

<template>
  <BaseCard v-if="scores.length === 0">
    <BaseEmpty message="이 분석에는 직무별 점수가 없어요." />
  </BaseCard>
  <QuadrantChart
    v-else-if="view === 'chart'"
    :scores="scores"
    :selected-id="selectedId"
    @select="$emit('select', $event)"
  />
  <ScoreTable v-else :scores="scores" :selected-id="selectedId" @select="$emit('select', $event)" />
</template>
