<script setup lang="ts">
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'

// S-08 상세를 불러오는 동안의 자리: 제목, 왼쪽(한 일·체크아웃), 오른쪽(역량·GitHub 링크·팀 공유).
</script>

<template>
  <BaseSkeletonArea class="flex flex-col gap-6">
    <div class="flex flex-col gap-2">
      <BaseSkeleton size-class="h-5 w-40" />
      <BaseSkeleton size-class="h-14 w-2/3 min-[380px]:h-7 md:h-11" />
      <BaseSkeleton size-class="h-8 w-28 md:hidden" />
    </div>
    <div class="flex flex-col items-start gap-6 lg:flex-row">
      <div class="flex w-full min-w-0 flex-1 flex-col gap-6">
        <BaseSkeleton shape="block" size-class="h-30 md:h-25" />
        <BaseSkeleton shape="block" size-class="h-46 md:h-41" />
      </div>
      <div class="flex w-full flex-col gap-4 lg:w-100 lg:shrink-0">
        <BaseSkeleton shape="block" size-class="h-46" />
        <BaseSkeleton shape="block" size-class="h-18.5" />
        <BaseSkeleton shape="block" size-class="h-18.5" />
      </div>
    </div>
  </BaseSkeletonArea>
</template>
