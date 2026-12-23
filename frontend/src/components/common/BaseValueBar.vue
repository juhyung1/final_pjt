<script setup lang="ts">
import { ref } from 'vue'
import { useSeenOnce } from '@/composables/useSeenOnce'
import { cn } from '@/utils/cn'

// 값 막대의 채워진 부분. 바탕 줄(높이·모서리·색)은 부르는 쪽이 그리고, 채움 색은 class 로 준다.
// 화면에 처음 보일 때 0에서 자라고, 값이 바뀌면 이전 길이에서 이어진다. 인쇄할 때는 바로 최종 길이다.
interface Props {
  /** 0~100 */
  percent: number
  /** 움직이지 않는다(이미지로 저장하는 카드) */
  still?: boolean
}

const { percent, still = false } = defineProps<Props>()
const bar = ref<HTMLElement | null>(null)
const isSeen = useSeenOnce(bar)
</script>

<template>
  <span
    ref="bar"
    :class="
      cn(
        'block h-full rounded-full',
        !still &&
          'transition-[width] duration-slow ease-out-soft print:animate-none print:transition-none',
        !still && isSeen && 'animate-bar-grow',
      )
    "
    :style="{ width: `${percent}%` }"
  />
</template>
