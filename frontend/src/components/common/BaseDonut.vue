<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSeenOnce } from '@/composables/useSeenOnce'
import { cn } from '@/utils/cn'

// 작은 도넛 그래프. 조각마다 값과 선 색(stroke-*)을 받고, 남는 부분은 옅은 바탕 선이 보인다.
// 뜻은 옆 글자가 전하므로 그림은 장식(aria-hidden)이다. 가운데 글은 슬롯으로 준다.
// 처음 보일 때 조각이 0에서 제 길이까지 돌아가며 그려진다.
interface Props {
  segments: { value: number; color: string }[]
  /** 한 바퀴에 해당하는 값 */
  total: number
}

const { segments, total } = defineProps<Props>()

const root = ref<HTMLElement | null>(null)
const isSeen = useSeenOnce(root)

const RING = 2 * Math.PI * 30
const arcs = computed(() => {
  let start = 0
  return segments
    .filter((segment) => segment.value > 0 && total > 0)
    .map((segment) => {
      const share = Math.min(1, segment.value / total)
      const arc = {
        color: segment.color,
        dash: `${RING * share} ${RING}`,
        turn: `rotate(${start * 360 - 90} 36 36)`,
      }
      start += share
      return arc
    })
})
</script>

<template>
  <span
    ref="root"
    class="relative inline-flex size-18 shrink-0 items-center justify-center"
    aria-hidden="true"
  >
    <svg viewBox="0 0 72 72" class="absolute inset-0 size-full" fill="none">
      <circle cx="36" cy="36" r="30" stroke-width="8" class="stroke-line-soft" />
      <circle
        v-for="(arc, index) in arcs"
        :key="index"
        cx="36"
        cy="36"
        r="30"
        stroke-width="8"
        :class="cn(arc.color, 'print:animate-none', isSeen && 'animate-ring-grow')"
        :stroke-dasharray="arc.dash"
        :transform="arc.turn"
      />
    </svg>
    <span class="relative"><slot /></span>
  </span>
</template>
