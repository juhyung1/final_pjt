<script setup lang="ts">
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'

// S-15 비교 결과 자리 표시: 기간 띠 · 축별 비교 표 · 새 근거 · 변화 흐름. 화면을 처음 열 때와 비교만 다시 불러올 때 같이 쓴다.
const HEIGHTS = [
  'h-30 md:h-19',
  'h-182 md:h-113 lg:h-88',
  'h-43.5 md:h-36',
  'h-466 md:h-285 lg:h-257.5',
]
</script>

<template>
  <div class="flex flex-col gap-6">
    <BaseSkeleton v-for="height in HEIGHTS" :key="height" shape="block" :size-class="height" />
  </div>
</template>
