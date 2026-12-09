<script setup lang="ts">
import { computed } from 'vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { statusInfo } from '@/api/experiments'
import { viewTransitionName } from '@/composables/useViewTransition'
import type { Experiment } from '@/types/experiment'
import { chipToneOf } from '@/utils/analysisTone'

// S-14 제목 줄(Figma "화면 제목", 간격 6): 위에 상태 칩 · 직무 이름 · "· 직무 보기 →", 아래에 할 일을 제목(Jalnan Gothic 34px)으로.
interface Props {
  experiment: Experiment
}

const { experiment } = defineProps<Props>()

// 목록 카드 제목과 이어지는 화면 전환 이름(composables/useViewTransition.ts)
const vtName = computed(() => viewTransitionName('experiment', experiment.id))
</script>

<template>
  <header class="flex min-w-0 flex-col gap-1.5">
    <p class="m-0 flex flex-wrap items-center gap-2 text-label font-semibold">
      <BaseChip :tone="chipToneOf(statusInfo(experiment.status).tone)">
        {{ statusInfo(experiment.status).label }}
      </BaseChip>
      <span v-if="experiment.jobRoleName" class="text-ink-soft">{{ experiment.jobRoleName }}</span>
      <RouterLink
        v-if="experiment.jobRoleId"
        class="text-primary-600 no-underline"
        :to="{ name: 'JobDetail', params: { id: experiment.jobRoleId } }"
      >
        · 직무 보기 →
      </RouterLink>
    </p>
    <h1
      class="m-0 font-heading text-display wrap-anywhere text-ink"
      :style="{ viewTransitionName: vtName }"
      :data-vt-name="vtName"
    >
      {{ experiment.task }}
    </h1>
  </header>
</template>
