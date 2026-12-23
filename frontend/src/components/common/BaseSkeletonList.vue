<script setup lang="ts">
import { cn } from '@/utils/cn'
import BaseSkeleton from './BaseSkeleton.vue'
import BaseSkeletonArea from './BaseSkeletonArea.vue'

// 목록을 처음 불러오는 동안 카드 모양 자리 표시를 count 개 보여 준다.
// itemClass·gapClass 는 실제 카드의 높이·간격과 같게 준다. 줄을 한 상자에 모은 목록이면 count 를 1로 두고 상자 전체 높이를 준다.
interface Props {
  count?: number
  itemClass?: string // 한 칸의 높이 등(토큰 클래스)
  gapClass?: string // 칸 사이 간격(토큰 클래스)
}

const { count = 3, itemClass = 'h-24', gapClass = 'gap-3.5' } = defineProps<Props>()
</script>

<template>
  <BaseSkeletonArea :class="cn('flex flex-col', gapClass)">
    <BaseSkeleton v-for="n in count" :key="n" shape="block" :size-class="itemClass" />
  </BaseSkeletonArea>
</template>
