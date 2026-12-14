<script setup lang="ts">
import { computed } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseIcon from '@/components/common/BaseIcon.vue'
import type { HomeExperiment } from '@/types/home'
import { nextAtLabel } from '@/utils/homeDates'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "진행 중인 실험"(Figma): 대표 실험 하나의 직무·작업 종류, 제목, 단계 진행 문구와 막대, PC 안내, "이어서 하기".
// 단계 진행(stepsDone/stepsTotal)과 다음 시각(nextAt)은 서버에 아직 없어 있을 때만 보인다(백엔드 필요).
// 실험이 없으면 빈 안내 + "실험 제안 받기".
interface Props {
  experiment: HomeExperiment | null
  today: string
}

const { experiment, today } = defineProps<Props>()

const tag = computed(() =>
  [experiment?.jobRoleName, experiment?.taskKind].filter(Boolean).join(' · '),
)
const progressText = computed(() => {
  if (!experiment) return ''
  const { stepsDone, stepsTotal, nextAt, budgetMinutes } = experiment
  const parts: string[] = []
  if (stepsDone !== null && stepsTotal) parts.push(`${stepsDone} / ${stepsTotal}단계 완료`)
  else if (budgetMinutes) parts.push(`예산 ${budgetMinutes}분`)
  const next = nextAtLabel(nextAt, today)
  if (next) parts.push(`${next} 이어서 진행`)
  return parts.join(' · ')
})
const percent = computed(() =>
  experiment?.stepsDone != null && experiment.stepsTotal
    ? Math.min(100, Math.round((experiment.stepsDone / experiment.stepsTotal) * 100))
    : null,
)
</script>

<template>
  <BaseCard radius="lg" gap="md" class="min-w-0 flex-1 self-stretch" data-tour="home-progress">
    <HomeCardHeader title="진행 중인 실험" link-label="실험실 →" :to="{ name: 'ExperimentList' }" />
    <template v-if="experiment">
      <div class="flex flex-col gap-1.5">
        <p v-if="tag" class="text-xs font-bold text-primary-800">{{ tag }}</p>
        <p class="font-heading text-xl wrap-anywhere text-ink">{{ experiment.task }}</p>
        <p v-if="progressText" class="text-label text-ink-soft">{{ progressText }}</p>
      </div>
      <div
        v-if="percent !== null"
        class="h-2 w-full overflow-hidden rounded-sm bg-chip-idle"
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
      <p class="flex items-center gap-1.5 text-xs text-ink-soft">
        <BaseIcon name="monitor" /> 실험 수행은 PC에서 할 수 있어요
      </p>
      <div>
        <BaseButton :to="{ name: 'ExperimentDetail', params: { id: String(experiment.id) } }">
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
