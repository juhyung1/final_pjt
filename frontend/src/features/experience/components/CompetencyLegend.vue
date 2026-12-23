<script setup lang="ts">
import BaseChip from '@/components/common/BaseChip.vue'
import type { CompetencyMark } from '@/types/experience'

// 역량 칩의 색이 어느 직무인지 알려 주는 범례(목록 위).
interface Props {
  items: CompetencyMark[]
}

defineProps<Props>()
</script>

<template>
  <ul v-if="items.length" class="flex flex-wrap items-center gap-1.5" aria-label="역량 색 범례">
    <li v-for="item in items" :key="item.label">
      <BaseChip :tone="item.tone">{{ item.label }}</BaseChip>
    </li>
  </ul>
</template>
