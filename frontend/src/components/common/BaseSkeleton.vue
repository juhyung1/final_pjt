<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// 불러오는 동안 자리를 잡아 주는 회색 덩어리. 이동하는 빛 없이 투명도만 천천히 오르내린다(움직임 줄이기 설정이면 멈춘다).
// 크기는 토큰 클래스로 넘긴다(예: size-class="h-4 w-40"). 화면 낭독기에는 읽히지 않는다.
interface Props {
  shape?: 'line' | 'block' | 'circle'
  sizeClass?: string
}

const { shape = 'line', sizeClass = '' } = defineProps<Props>()

const classes = computed(() =>
  cn(
    'block animate-skeleton-pulse bg-chip-idle motion-reduce:animate-none',
    shape === 'circle'
      ? 'size-10 rounded-full'
      : shape === 'block'
        ? 'h-24 w-full rounded-lg'
        : 'h-4 w-full rounded-sm',
    sizeClass,
  ),
)
</script>

<template>
  <span :class="classes" aria-hidden="true"></span>
</template>
