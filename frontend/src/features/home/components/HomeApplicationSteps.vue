<script setup lang="ts">
import { cn } from '@/utils/cn'
import type { HomeApplicationCount } from '../homeView'

// 홈 "지원 현황과 관심 공고"의 윗줄: 지원 단계별 개수. 누르면 그 단계만 거른 지원 관리로 간다.
interface Props {
  steps: HomeApplicationCount[]
}

defineProps<Props>()
</script>

<template>
  <ul
    class="grid grid-cols-5 rounded-md border border-line-soft"
    aria-label="지원 단계별 개수"
    data-testid="home-application-steps"
  >
    <li
      v-for="step in steps"
      :key="step.value"
      class="min-w-0 border-l border-line-soft first:border-l-0"
    >
      <RouterLink
        :to="{ name: 'Schedules', query: { status: step.value } }"
        class="flex flex-col items-center gap-1 px-1 py-3 no-underline transition-colors duration-fast ease-out-soft hover:bg-neutral-100"
      >
        <b
          :class="
            cn(
              'font-component text-xl leading-tight tabular-nums',
              step.count ? 'text-ink' : 'text-ink-muted',
            )
          "
          >{{ step.count }}</b
        >
        <span class="text-center text-micro text-ink-soft">{{ step.label }}</span>
      </RouterLink>
    </li>
  </ul>
</template>
