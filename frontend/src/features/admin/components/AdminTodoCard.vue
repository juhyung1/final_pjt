<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { cn } from '@/utils/cn'
import type { AdminDashboardTodo } from '@/types/admin'
import { formatCount, todoItems } from '../adminDashboardText'

// 대시보드의 처리할 일: 건수와 그 목록으로 가는 줄. 0건이면 흐리게 두고 링크를 걸지 않는다.
interface Props {
  todo: AdminDashboardTodo
}

const { todo } = defineProps<Props>()
const items = computed(() => todoItems(todo))
</script>

<template>
  <BaseCard title="처리할 일">
    <ul class="flex flex-col divide-y divide-line-soft">
      <li v-for="item in items" :key="item.label">
        <component
          :is="item.count ? 'RouterLink' : 'div'"
          :to="item.count ? item.to : undefined"
          :class="
            cn(
              'flex items-center justify-between gap-3 py-3 text-label no-underline',
              item.count ? 'text-ink hover:text-primary-600' : 'text-ink-muted',
            )
          "
        >
          <span>{{ item.label }}</span>
          <b class="font-component text-body-md tabular-nums">{{ formatCount(item.count) }}건</b>
        </component>
      </li>
    </ul>
  </BaseCard>
</template>
