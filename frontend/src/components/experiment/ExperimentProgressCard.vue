<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import type { Experiment } from '@/types/experiment'
import { cn } from '@/utils/cn'

// S-14 왼쪽 좁은 칸: 계획 - 진행 중 - 완료 세 단계 중 지금 위치와 시간. 단계 사이는 선으로 잇는다.
// 중단한 실험은 완료 자리에 "중단"과 이유를 보인다. 진행률(%)은 서버에 없어 보이지 않는다.
interface Props {
  experiment: Experiment
}

const { experiment } = defineProps<Props>()

const STEPS = ['계획', '진행 중', '완료']
const POSITIONS: Record<string, number> = { PLANNED: 0, IN_PROGRESS: 1, COMPLETED: 2, STOPPED: 2 }

const stopped = computed(() => experiment.status === 'STOPPED')
const position = computed(() => POSITIONS[experiment.status] ?? 0)
const steps = computed(() =>
  STEPS.map((label, index) => ({
    label: stopped.value && index === 2 ? '중단' : label,
    passed: index < position.value || experiment.status === 'COMPLETED',
    current: index === position.value,
  })),
)
function markOf(step: { passed: boolean; current: boolean }) {
  if (step.current && stopped.value) return 'stopped'
  if (step.passed) return 'done'
  return step.current ? 'active' : 'todo'
}
</script>

<template>
  <BaseCard title="진행 상태" padding="md">
    <ol class="flex flex-col">
      <li
        v-for="(step, index) in steps"
        :key="step.label"
        :aria-current="step.current ? 'step' : undefined"
        class="flex flex-col"
      >
        <BaseStatus :mark="markOf(step)" :size="step.current ? 'md' : 'sm'">{{
          step.label
        }}</BaseStatus>
        <span
          v-if="index < steps.length - 1"
          :class="cn('ml-2 h-5 w-0.5', index < position ? 'bg-primary-600' : 'bg-line')"
          aria-hidden="true"
        ></span>
      </li>
    </ol>
    <p v-if="stopped" class="text-label wrap-anywhere whitespace-pre-wrap text-ink-soft">
      {{
        experiment.stopReason
          ? `중단 이유: ${experiment.stopReason}`
          : '중단한 이유를 적지 않았어요.'
      }}
    </p>
    <dl class="flex items-baseline justify-between gap-3 border-t border-line-soft pt-3 text-sm">
      <dt class="text-ink-muted">시간</dt>
      <dd class="font-semibold text-ink">
        {{ experiment.budgetMinutes ? `${experiment.budgetMinutes}분` : '적지 않았어요' }}
      </dd>
    </dl>
  </BaseCard>
</template>
