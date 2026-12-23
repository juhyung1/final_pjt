<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import { cn } from '@/utils/cn'
import type { HomeScheduleRow } from '../homeView'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "다가오는 일정": 맨 앞에 남은 날(D-n)을 크게, 옆에 제목과 날짜·보조 글자. 최대 3줄. 줄을 누르면 내 일정 화면의 다가오는 일정으로 간다.
// 당일·하루 전은 빨강, 5일 전부터 파랑, 그 밖은 잉크색이다(deadlineTone).
interface Props {
  rows: HomeScheduleRow[]
}

defineProps<Props>()

const TONE_CLASSES = {
  danger: 'text-danger-600',
  primary: 'text-primary-600',
  neutral: 'text-ink',
} as const
</script>

<template>
  <BaseCard radius="lg" gap="md" class="min-w-0 lg:col-span-5">
    <HomeCardHeader title="다가오는 일정" link-label="전체" :to="{ name: 'Schedules' }" />
    <ul v-if="rows.length" class="flex flex-col">
      <li
        v-for="row in rows"
        :key="row.key"
        class="border-b border-line-soft py-1 first:pt-0 last:border-b-0 last:pb-0"
      >
        <RouterLink
          :to="{ name: 'Schedules' }"
          class="-mx-2 flex items-center gap-4 rounded-md px-2 py-2 no-underline transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
        >
          <span
            :class="
              cn(
                'w-15 shrink-0 font-component text-xl font-bold tabular-nums',
                TONE_CLASSES[row.tone],
              )
            "
          >
            {{ row.dday }}
          </span>
          <span class="flex min-w-0 flex-col gap-0.5">
            <span class="truncate text-body-md font-semibold text-ink">{{ row.title }}</span>
            <span class="truncate text-xs text-ink-soft">{{ row.date }} · {{ row.sub }}</span>
          </span>
        </RouterLink>
      </li>
    </ul>
    <p v-else class="text-label text-ink-soft">다가오는 일정이 없어요.</p>
  </BaseCard>
</template>
