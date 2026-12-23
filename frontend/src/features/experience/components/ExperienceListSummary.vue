<script setup lang="ts">
import BaseNumberRoll from '@/components/common/BaseNumberRoll.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import type { CompetencyMark } from '@/types/experience'
import CompetencyLegend from './CompetencyLegend.vue'

// S-06 목록 바로 위 줄: 왼쪽 건수, 오른쪽 역량 색 범례. 아직 모르는 값(null)은 같은 크기의 자리 표시로 두어 목록이 밀리지 않게 한다.
interface Props {
  total: number | null
  hasItems: boolean
  legend: CompetencyMark[] | null
}

defineProps<Props>()
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <p v-if="total !== null" class="flex items-center gap-2" aria-live="polite">
      <strong class="text-md font-bold text-ink"><BaseNumberRoll :value="total" />건</strong>
      <span class="text-label text-ink-muted">최신 날짜 먼저</span>
    </p>
    <BaseSkeleton v-else size-class="h-6 w-40" />
    <template v-if="total === null || hasItems">
      <!-- 범례는 좁은 화면에서 두 줄이다 -->
      <BaseSkeleton
        v-if="total === null || legend === null"
        size-class="h-14.5 w-full md:h-6.5 md:w-96"
      />
      <CompetencyLegend v-else :items="legend" />
    </template>
  </div>
</template>
