<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// 불러오는 동안 자리를 잡아 주는 점 무늬 덩어리. 점의 진하기가 왼쪽에서 오른쪽으로 물결친다(움직임 줄이기 설정이면 멈춘 점만 보인다).
// 크기는 토큰 클래스로 넘긴다(예: size-class="h-4 w-40"). 화면 낭독기에는 읽히지 않는다.
interface Props {
  shape?: 'line' | 'block' | 'circle'
  sizeClass?: string
}

const { shape = 'line', sizeClass = '' } = defineProps<Props>()

const classes = computed(() =>
  cn(
    'block skeleton-dots',
    shape === 'circle'
      ? 'size-10 rounded-full'
      : shape === 'block'
        ? 'h-24 w-full rounded-lg border border-line-card bg-surface'
        : 'h-4 w-full rounded-sm',
    sizeClass,
  ),
)
</script>

<template>
  <span :class="classes" aria-hidden="true"></span>
</template>
