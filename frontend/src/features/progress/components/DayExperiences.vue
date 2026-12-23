<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import type { Experience } from '@/types/experience'
import { experienceTitle } from '@/utils/experienceTitle'
import { dateLabel } from '../points'

// 잔디에서 고른 날의 경험 기록 줄 목록
interface Props {
  date: string
  items: Experience[]
}

defineProps<Props>()
</script>

<template>
  <BaseCard :title="`${dateLabel(date)} 기록 ${items.length}건`" aria-live="polite">
    <ul class="flex flex-col divide-y divide-line-soft">
      <li v-for="item in items" :key="item.id" class="flex items-center gap-3 py-3">
        <RouterLink
          class="min-w-0 flex-1 truncate text-body-md font-semibold text-ink no-underline hover:text-primary-600"
          :to="{ name: 'ExperienceDetail', params: { id: String(item.id) } }"
          >{{ experienceTitle(item) }}</RouterLink
        >
        <ExperienceTypeBadge v-if="item.type" :type="item.type" class="shrink-0" />
      </li>
    </ul>
  </BaseCard>
</template>
