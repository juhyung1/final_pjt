<script setup lang="ts">
import { computed } from 'vue'

// 작은 도넛 그래프. 조각마다 값과 선 색(stroke-*)을 받고, 남는 부분은 옅은 바탕 선이 보인다.
// 뜻은 옆 글자가 전하므로 그림은 장식(aria-hidden)이다. 가운데 글은 슬롯으로 준다.
interface Props {
  segments: { value: number; color: string }[]
  /** 한 바퀴에 해당하는 값 */
  total: number
}

const { segments, total } = defineProps<Props>()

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
        :class="arc.color"
        :stroke-dasharray="arc.dash"
        :transform="arc.turn"
      />
    </svg>
    <span class="relative"><slot /></span>
  </span>
</template>
