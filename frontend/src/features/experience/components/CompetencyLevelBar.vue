<script setup lang="ts">
import { computed } from 'vue'
import { levelLabel } from '@/api/experiences'
import type { CompetencyLevel } from '@/types/experience'
import { cn } from '@/utils/cn'

// 참여 수준 막대: 도움받아 함은 1칸, 혼자 함은 2칸을 채운다. 뜻은 옆 글자가 전하므로 막대는 장식이다.
interface Props {
  level: CompetencyLevel | null
}

const { level } = defineProps<Props>()
const filled = computed(() => level ?? 0)
</script>

<template>
  <span class="flex items-center gap-2">
    <span class="flex flex-1 gap-1" aria-hidden="true">
      <span
        v-for="cell in 2"
        :key="cell"
        :class="cn('h-2 flex-1 rounded-full', cell <= filled ? 'bg-primary-600' : 'bg-neutral-100')"
      />
    </span>
    <span class="w-28 shrink-0 text-right text-xs text-ink-muted">{{ levelLabel(level) }}</span>
  </span>
</template>
