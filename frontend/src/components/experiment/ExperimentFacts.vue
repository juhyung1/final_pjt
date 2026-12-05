<script setup lang="ts">
import type { FactRow } from '@/features/experiment/types/view'
import { cn } from '@/utils/cn'

// 라벨과 값을 한 줄씩 보여 주는 목록(계획·회고). 값이 비면 emptyText 를 흐리게 보여 준다.
interface Props {
  rows: FactRow[]
}

defineProps<Props>()
</script>

<template>
  <dl class="m-0 flex flex-col gap-4">
    <div v-for="row in rows" :key="row.label" class="flex flex-col gap-1 sm:flex-row sm:gap-3">
      <dt class="text-body-sm font-medium text-ink-muted sm:w-32 sm:shrink-0">{{ row.label }}</dt>
      <dd :class="cn('m-0 min-w-0 flex-1 break-words', row.long && 'whitespace-pre-wrap')">
        <a
          v-if="row.value && row.href"
          class="text-primary"
          :href="row.href"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ row.value }}
        </a>
        <template v-else-if="row.value">{{ row.value }}</template>
        <span v-else class="text-ink-muted">{{ row.emptyText }}</span>
      </dd>
    </div>
  </dl>
</template>
