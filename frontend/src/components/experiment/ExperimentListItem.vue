<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import type { Experiment } from '@/types/experiment'
import ExperimentStatusBadge from './ExperimentStatusBadge.vue'

// S-13 목록의 실험 한 줄. 카드 어디를 눌러도 상세로 가도록 링크를 카드 전체로 넓힌다(after 가상 요소).
interface Props {
  item: Experiment
}

defineProps<Props>()
</script>

<template>
  <BaseCard
    as="article"
    class="relative has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
  >
    <div class="flex flex-wrap items-center gap-2 text-body-sm text-ink-muted">
      <ExperimentStatusBadge :status="item.status" />
      <span v-if="item.jobRoleName">{{ item.jobRoleName }}</span>
      <template v-if="item.budgetMinutes">
        <span aria-hidden="true">·</span>
        <span>{{ item.budgetMinutes }}분</span>
      </template>
    </div>
    <h2 class="text-body-md font-medium text-ink">
      <RouterLink
        class="line-clamp-2 text-ink no-underline after:absolute after:inset-0 focus-visible:outline-none"
        :to="{ name: 'ExperimentDetail', params: { id: item.id } }"
      >
        {{ item.task }}
      </RouterLink>
    </h2>
  </BaseCard>
</template>
