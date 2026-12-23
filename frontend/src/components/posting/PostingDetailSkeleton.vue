<script setup lang="ts">
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'

// S-20 공고 상세를 불러오는 동안의 자리 표시. 등록 공고와 실시간 공고가 같이 쓴다(배치가 같다).
interface Props {
  live?: boolean // 실시간 공고는 본문 카드가 둘이고 소개 줄이 짧고 오른쪽에 AI 도우미가 없다
}

const { live = false } = defineProps<Props>()
</script>

<template>
  <BaseSkeletonArea
    class="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-8 xl:gap-12 xl:px-8 2xl:px-16"
  >
    <div class="flex min-w-0 flex-1 flex-col gap-6">
      <div class="flex flex-col gap-3.5">
        <div class="flex flex-col gap-2.5">
          <BaseSkeleton size-class="h-4.5 w-24" />
          <BaseSkeleton size-class="h-7 w-4/5" />
        </div>
        <BaseSkeleton :size-class="live ? 'h-5 w-3/5' : 'h-10 w-3/5 md:h-5'" />
        <BaseSkeleton :size-class="live ? 'h-11 w-3/4' : 'h-14 w-3/4 md:h-11'" />
      </div>
      <BaseSkeleton size-class="h-11 w-60" />
      <template v-if="live">
        <BaseSkeleton shape="block" size-class="h-78" />
        <BaseSkeleton shape="block" size-class="h-45" />
      </template>
      <BaseSkeleton v-else shape="block" size-class="h-51 md:h-45.5" />
    </div>
    <div class="flex w-90 shrink-0 flex-col gap-6 max-lg:hidden">
      <BaseSkeleton v-if="!live" shape="block" size-class="h-72.5" />
      <BaseSkeleton shape="block" size-class="h-32" />
      <BaseSkeleton v-if="!live" shape="block" size-class="h-84" />
    </div>
  </BaseSkeletonArea>
</template>
