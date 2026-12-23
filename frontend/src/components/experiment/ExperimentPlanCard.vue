<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { FactRow } from '@/features/experiment/types/view'
import type { Experiment } from '@/types/experiment'
import ExperimentFacts from './ExperimentFacts.vue'

// S-14 "계획" 카드: 기대 결과물과 성공 기준. 할 일은 화면 제목과 같고 시간은 진행 상태 칸에 있어 여기서 반복하지 않는다.
interface Props {
  experiment: Experiment
}

const { experiment } = defineProps<Props>()

const EMPTY = '적지 않았어요'
const rows = computed<FactRow[]>(() => [
  { label: '기대 결과물', value: experiment.expectedOutput, emptyText: EMPTY },
  { label: '성공 기준', value: experiment.criterion, emptyText: EMPTY },
])
</script>

<template>
  <BaseCard title="계획" gap="md">
    <ExperimentFacts class="text-body-md text-ink" :rows="rows" />
  </BaseCard>
</template>
