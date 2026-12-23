<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import ExperienceMeta from '@/features/experience/components/ExperienceMeta.vue'
import type { CompetencyMark, Experience } from '@/types/experience'
import { experienceTitle } from '@/utils/experienceTitle'
import { dateLabel } from '../grass'

// 잔디에서 고른 날의 경험 기록 줄 목록
interface Props {
  date: string
  items: Experience[]
  marks?: ReadonlyMap<number, CompetencyMark>
}

defineProps<Props>()
</script>

<template>
  <BaseCard :title="`${dateLabel(date)} 기록 ${items.length}건`" aria-live="polite">
    <ul class="flex flex-col divide-y divide-line-soft">
      <li
        v-for="item in items"
        :key="item.id"
        class="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3"
      >
        <RouterLink
          class="min-w-0 grow basis-60 truncate text-body-md font-semibold text-ink no-underline hover:text-primary-600"
          :to="{ name: 'ExperienceDetail', params: { id: String(item.id) } }"
          >{{ experienceTitle(item) }}</RouterLink
        >
        <ExperienceMeta :item="item" :marks="marks" />
      </li>
    </ul>
  </BaseCard>
</template>
