<script setup lang="ts">
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'

// S-15 비교 결과 자리 표시: 위치 변화 한 줄과 기준 안내 · 직무별 전후 표 · 변화 흐름과 새 근거. 화면을 처음 열 때와 비교만 다시 불러올 때 같이 쓴다.
interface Props {
  /** 비교만 다시 불러올 때는 변화 흐름 카드가 따로 보이므로 표까지만 그린다 */
  tableOnly?: boolean
}

const { tableOnly = false } = defineProps<Props>()
</script>

<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-col gap-3">
      <BaseSkeleton size-class="h-12 w-2/3 md:h-6 md:w-72" />
      <BaseSkeleton size-class="h-14.5 w-full md:h-4.75 md:w-2/3" />
    </div>
    <!-- 휴대폰 폭(375px 앞뒤)에서 표의 글이 접히는 줄 수가 달라 높이를 나눈다 -->
    <BaseSkeleton shape="block" size-class="h-164.5 min-[375px]:h-147 md:h-96" />
    <div v-if="!tableOnly" class="flex flex-col gap-5 lg:flex-row lg:items-start">
      <BaseSkeleton shape="block" size-class="h-167.5 lg:min-w-0 lg:flex-1" />
      <BaseSkeleton shape="block" size-class="h-40.5 lg:w-80 lg:flex-none" />
    </div>
  </div>
</template>
