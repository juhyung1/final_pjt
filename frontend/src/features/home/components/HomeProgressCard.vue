<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { HomeExperiment } from '@/types/home'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "진행 중인 실험": 대표 실험 하나의 제목, "직무 · 진행 단계(없으면 예산 시간)" 한 줄, 막대, "이어서 하기".
// 단계 진행(stepsDone/stepsTotal)은 서버에 아직 없어 막대와 함께 있을 때만 보인다(백엔드 필요).
interface Props {
  experiment: HomeExperiment | null
}

const { experiment } = defineProps<Props>()

const summary = computed(() => {
  if (!experiment) return ''
  const { jobRoleName, stepsDone, stepsTotal, budgetMinutes } = experiment
  const hasSteps = stepsDone !== null && Boolean(stepsTotal)
  const progress = hasSteps
    ? `${stepsDone} / ${stepsTotal}단계 완료`
    : budgetMinutes
      ? `${budgetMinutes}분`
      : ''
  return [jobRoleName, progress].filter(Boolean).join(' · ')
})
const percent = computed(() =>
  experiment?.stepsDone != null && experiment.stepsTotal
    ? Math.min(100, Math.round((experiment.stepsDone / experiment.stepsTotal) * 100))
    : null,
)
</script>

<template>
  <BaseCard radius="lg" gap="md" class="min-w-0">
    <HomeCardHeader title="진행 중인 실험" link-label="전체" :to="{ name: 'ExperimentList' }" />
    <template v-if="experiment">
      <div class="flex flex-col gap-1">
        <p class="line-clamp-2 text-body-md font-semibold wrap-anywhere text-ink">
          {{ experiment.task }}
        </p>
        <p v-if="summary" class="text-xs text-ink-soft">{{ summary }}</p>
      </div>
      <div
        v-if="percent !== null"
        class="h-1 w-full overflow-hidden bg-line-soft"
        role="progressbar"
        :aria-valuenow="percent"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div
          class="h-full w-full origin-left bg-primary-600 transition-transform duration-slow ease-out-soft"
          :style="{ transform: `scaleX(${percent / 100})` }"
        />
      </div>
      <div class="mt-auto">
        <BaseButton
          size="sm"
          :to="{ name: 'ExperimentDetail', params: { id: String(experiment.id) } }"
        >
          이어서 하기
        </BaseButton>
      </div>
    </template>
    <template v-else>
      <p class="text-label text-ink-soft">아직 진행 중인 실험이 없어요.</p>
      <div>
        <BaseButton variant="secondary" :to="{ name: 'ExperimentProposal' }"
          >실험 제안으로</BaseButton
        >
      </div>
    </template>
  </BaseCard>
</template>
