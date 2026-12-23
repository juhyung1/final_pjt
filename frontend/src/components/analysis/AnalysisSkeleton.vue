<script setup lang="ts">
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'

// S-10 직무 분석을 불러오는 동안의 자리: 4분면, 근거 패널, 브리핑. 제목 줄·분석 기간·보기 전환은 화면이 그대로 둔다.
</script>

<template>
  <BaseSkeletonArea class="flex flex-col gap-6">
    <div class="flex flex-col items-start gap-6 lg:flex-row">
      <div class="w-full min-w-0 lg:flex-1">
        <BaseSkeleton shape="block" size-class="h-140 lg:h-136" />
      </div>
      <!-- 근거 패널은 화면 높이에 맞춰 잘리므로(EvidencePanel 의 maxHeight) 같은 식으로 높이를 준다. -->
      <BaseSkeleton
        shape="block"
        size-class="w-full lg:w-92 lg:shrink-0"
        :style="{ height: 'calc(100vh - var(--header-height) - 2rem)' }"
      />
    </div>
    <BaseSkeleton shape="block" size-class="h-71 md:h-43" />
  </BaseSkeletonArea>
</template>
