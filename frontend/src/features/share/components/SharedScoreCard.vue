<script setup lang="ts">
import { computed } from 'vue'
import { QUADRANT_NAMES, holdReasonText } from '@/api/analyses'
import AxisBar from '@/components/analysis/AxisBar.vue'
import QuadrantChart from '@/components/analysis/QuadrantChart.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { AnalysisScore, Quadrant } from '@/types/analysis'
import type { SharedAnalysis } from '@/types/share'

// 멘토 화면의 점수(12/23 A+B): 왼쪽 4분면에 공유된 직무 점 하나, 오른쪽에 칸 이름과 막대 두 개. 보류면 그래프 없이 이유만 보인다.
interface Props {
  result: SharedAnalysis
  isHold: boolean
}

const { result, isHold } = defineProps<Props>()

const isQuadrant = (value: string | null): value is Quadrant =>
  value !== null && value in QUADRANT_NAMES
const quadrant = computed(() => (isQuadrant(result.quadrant) ? result.quadrant : null))
// 직무 번호는 공유 응답에 없다(직무가 하나라 0 으로 둔다)
const scores = computed<AnalysisScore[]>(() => [
  {
    jobRoleId: 0,
    jobRoleName: result.jobRoleName,
    experienceScore: result.experienceScore,
    preferenceScore: result.preferenceScore,
    evidenceCount: result.evidenceCount,
    preferenceDays: 0,
    quadrant: quadrant.value,
    holdReason: result.holdReason,
    plottable: true,
  },
])
</script>

<template>
  <BaseCard v-if="isHold" title="근거 부족" gap="tight">
    <p class="text-body-md text-ink">{{ holdReasonText(result.holdReason) }}</p>
    <p class="text-xs text-ink-muted">근거 {{ result.evidenceCount }}건 기준</p>
  </BaseCard>
  <div v-else class="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
    <QuadrantChart :scores="scores" readonly />
    <BaseCard :title="quadrant ? QUADRANT_NAMES[quadrant] : '두 가지 점수'" gap="loose">
      <AxisBar axis="experience" :value="result.experienceScore" animated />
      <AxisBar axis="preference" :value="result.preferenceScore" animated />
      <p class="text-xs text-ink-muted">근거 {{ result.evidenceCount }}건 기준</p>
    </BaseCard>
  </div>
</template>
