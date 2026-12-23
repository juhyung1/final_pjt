<script setup lang="ts">
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'

// S-06 홈을 불러오는 동안의 자리 표시. 칸 배치는 HomeView 와 같다: 인사 · 안내 띠 · 기록/분석 · 카드 3칸 · 카드 2칸.
</script>

<template>
  <BaseSkeletonArea class="flex flex-col gap-6">
    <div class="mb-2 flex flex-col gap-2.5 border-b border-line pb-6">
      <BaseSkeleton size-class="h-14 w-3/4 md:h-7 lg:h-11" />
      <BaseSkeleton size-class="h-12 w-full md:h-6 md:w-1/2" />
    </div>
    <BaseSkeleton shape="block" size-class="h-60 md:h-32" />
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <BaseSkeleton shape="block" size-class="h-82 lg:col-span-5 lg:h-auto" />
      <BaseSkeleton shape="block" size-class="h-119 md:h-113 lg:col-span-7" />
    </div>
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <BaseSkeleton shape="block" size-class="h-60 md:h-54 lg:h-auto" />
      <BaseSkeleton shape="block" size-class="h-76 lg:h-auto" />
      <BaseSkeleton shape="block" size-class="h-92" />
    </div>
    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <BaseSkeleton shape="block" size-class="h-58" />
      <BaseSkeleton shape="block" size-class="h-47 md:h-42 lg:h-auto" />
    </div>
  </BaseSkeletonArea>
</template>
