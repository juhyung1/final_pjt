<script setup lang="ts">
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'

// S-27 챌린지 상세를 불러오는 동안의 자리 표시: 이미지와 소개 · 인증하기/인증 내역 · 기록 현황.
</script>

<template>
  <BaseSkeletonArea class="flex flex-col gap-6">
    <div class="flex flex-col gap-6 md:flex-row">
      <BaseSkeleton size-class="h-50 rounded-lg md:w-90 md:flex-none" />
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <BaseSkeleton size-class="h-7 w-4/5" />
        <BaseSkeleton size-class="h-12 w-full" />
        <BaseSkeleton size-class="h-5 w-2/3" />
        <BaseSkeleton size-class="h-9 w-full" />
        <BaseSkeleton size-class="h-28.5 w-2/5 md:h-20 lg:h-12" />
      </div>
    </div>
    <div
      class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:grid-rows-[auto_1fr] lg:items-start"
    >
      <BaseSkeleton shape="block" size-class="h-85 min-[375px]:h-79.5" />
      <BaseSkeleton shape="block" size-class="h-139 md:h-124 lg:row-span-2 lg:h-139" />
      <BaseSkeleton shape="block" size-class="h-76.5" />
    </div>
  </BaseSkeletonArea>
</template>
