<script setup lang="ts">
import type { FactRow } from '@/features/experiment/types/view'
import BaseClampText from '@/components/common/BaseClampText.vue'

// 라벨과 값을 한 줄씩 보여 주는 목록(계획·회고). 값이 비면 emptyText 를 흐리게 보여 준다.
interface Props {
  rows: FactRow[]
}

defineProps<Props>()
</script>

<template>
  <dl class="m-0 flex flex-col gap-4">
    <div v-for="row in rows" :key="row.label" class="flex flex-col gap-1 sm:flex-row sm:gap-3">
      <dt class="text-sm font-medium text-ink-muted sm:w-32 sm:shrink-0">{{ row.label }}</dt>
      <dd class="m-0 min-w-0 flex-1 break-words">
        <ul v-if="row.links?.length" class="m-0 flex list-none flex-col gap-1 p-0">
          <li v-for="link in row.links" :key="link.href">
            <a class="text-primary-600" :href="link.href" target="_blank" rel="noopener noreferrer">
              {{ link.text }}
            </a>
          </li>
        </ul>
        <a
          v-else-if="row.value && row.href"
          class="text-primary-600"
          :href="row.href"
          target="_blank"
          rel="noopener noreferrer"
        >
          {{ row.value }}
        </a>
        <!-- 긴 글(회고 본문 등)은 6줄까지만 보이고 넘치면 [더보기] -->
        <BaseClampText v-else-if="row.value && row.long" :text="row.value" preserve-lines />
        <template v-else-if="row.value">{{ row.value }}</template>
        <span v-else class="text-ink-muted">{{ row.emptyText }}</span>
      </dd>
    </div>
  </dl>
</template>
