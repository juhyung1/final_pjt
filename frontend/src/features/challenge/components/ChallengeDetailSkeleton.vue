<script setup lang="ts">
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'

// S-27 챌린지 상세를 불러오는 동안의 자리 표시: 이미지와 소개 · 인증하기/인증 내역 · 기록 현황.
</script>

<template>
  <BaseSkeletonArea class="flex flex-col gap-6">
    <div class="flex flex-col gap-6 md:flex-row">
      <BaseSkeleton shape="block" size-class="h-50 md:w-90 md:flex-none" />
      <div class="flex min-w-0 flex-1 flex-col gap-2">
        <BaseSkeleton size-class="h-14 w-4/5 lg:h-11" />
        <BaseSkeleton size-class="h-19 w-full md:h-26 lg:h-12" />
        <BaseSkeleton size-class="h-7 w-2/3" />
        <BaseSkeleton size-class="h-10 w-full" />
        <BaseSkeleton size-class="h-11 w-2/5" />
      </div>
    </div>
    <div class="flex flex-col items-start gap-6 lg:flex-row">
      <BaseSkeleton shape="block" size-class="h-78.5 lg:flex-1" />
      <BaseSkeleton shape="block" size-class="h-192 md:h-99 lg:h-142 lg:w-105 lg:flex-none" />
    </div>
    <BaseSkeleton shape="block" size-class="h-184 md:h-168" />
  </BaseSkeletonArea>
</template>
