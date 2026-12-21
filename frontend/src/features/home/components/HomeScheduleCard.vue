<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import { cn } from '@/utils/cn'
import type { HomeScheduleRow } from '../homeView'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "다가오는 일정"(Figma): 날짜 칸(숫자 + 요일)과 제목·보조 글자 한 줄씩 최대 3줄. 공고 마감은 coral 색이다.
interface Props {
  rows: HomeScheduleRow[]
}

defineProps<Props>()
</script>

<template>
  <BaseCard radius="lg" gap="tight" class="min-w-0 flex-1 self-stretch" data-tour="home-schedule">
    <HomeCardHeader title="다가오는 일정" link-label="내 일정 →" :to="{ name: 'Schedules' }" />
    <ul v-if="rows.length" class="flex flex-col">
      <li v-for="row in rows" :key="row.key" class="flex items-center gap-3.5 py-1.5">
        <span
          :class="
            cn(
              'flex size-13 shrink-0 flex-col items-center justify-center rounded-lg',
              row.urgent ? 'bg-coral-50' : 'bg-primary-50',
            )
          "
        >
          <span
            :class="cn('font-heading text-lg', row.urgent ? 'text-coral-600' : 'text-primary-800')"
          >
            {{ row.day }}
          </span>
          <span class="text-micro text-ink-soft">{{ row.weekday }}</span>
        </span>
        <span class="flex min-w-0 flex-col gap-0.75">
          <span class="truncate text-body-md text-ink">{{ row.title }}</span>
          <span :class="cn('truncate text-xs', row.urgent ? 'text-coral-600' : 'text-ink-soft')">
            {{ row.sub }}
          </span>
        </span>
      </li>
    </ul>
    <p v-else class="text-label text-ink-soft">다가오는 일정이 없어요.</p>
  </BaseCard>
</template>
