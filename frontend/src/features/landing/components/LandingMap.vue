<script setup lang="ts">
import { computed } from 'vue'
import type { MapLayout, MapPoint } from '../mapData'

// 랜딩의 직무 지도 예시 그림(경험 근거 × 다시 해보고 싶은 정도). 사분면 4칸 + 점 3개를 SVG 로 그린다.
interface Props {
  layout: MapLayout
}

const { layout } = defineProps<Props>()

const plot = computed(() => layout.plot)
const lines = computed(() => {
  const { x, y, w, h } = layout.plot
  return {
    vertical: [0, 1, 2, 3, 4].map((i) => x + (w * i) / 4),
    horizontal: [0, 1, 2, 3, 4].map((i) => y + (h * i) / 4),
  }
})

const HALO: Record<MapPoint['tone'], string> = {
  primary: 'fill-primary-100',
  purple: 'fill-point-halo',
  slate: 'fill-neutral-200',
}
const CORE: Record<MapPoint['tone'], string> = {
  primary: 'fill-primary-600',
  purple: 'fill-purple-300',
  slate: 'fill-ink-muted',
}
</script>

<template>
  <svg
    :viewBox="`0 0 ${layout.width} ${layout.height}`"
    class="w-full font-body"
    role="img"
    aria-label="경험 근거와 다시 해보고 싶은 정도로 본 직무 지도 예시. 백엔드, QA, 데이터 세 직무가 표시돼요."
  >
    <rect
      :x="plot.x"
      :y="plot.y"
      :width="plot.w / 2"
      :height="plot.h / 2"
      class="fill-surface-soft"
    />
    <rect
      :x="plot.x + plot.w / 2"
      :y="plot.y"
      :width="plot.w / 2"
      :height="plot.h / 2"
      class="fill-point-halo"
    />
    <rect
      :x="plot.x"
      :y="plot.y + plot.h / 2"
      :width="plot.w / 2"
      :height="plot.h / 2"
      class="fill-surface-soft"
    />
    <rect
      :x="plot.x + plot.w / 2"
      :y="plot.y + plot.h / 2"
      :width="plot.w / 2"
      :height="plot.h / 2"
      class="fill-purple-300/15"
    />
    <line
      v-for="x in lines.vertical"
      :key="`v${x}`"
      :x1="x"
      :x2="x"
      :y1="plot.y"
      :y2="plot.y + plot.h"
      class="stroke-line-soft"
    />
    <line
      v-for="y in lines.horizontal"
      :key="`h${y}`"
      :x1="plot.x"
      :x2="plot.x + plot.w"
      :y1="y"
      :y2="y"
      class="stroke-line-soft"
    />
    <text x="25" y="36" class="fill-ink text-sm font-bold">경험 근거</text>
    <text x="31" :y="plot.y + 12" class="fill-ink-muted text-label">많음</text>
    <text x="34" :y="plot.y + plot.h - 4" class="fill-ink-muted text-label">적음</text>
    <text :x="plot.x" :y="plot.y + plot.h + 25" class="fill-ink-muted text-label">낮음</text>
    <text :x="plot.x + plot.w - 26" :y="plot.y + plot.h + 25" class="fill-ink-muted text-label">
      높음
    </text>
    <text :x="plot.x + plot.w - 150" :y="plot.y + plot.h + 40" class="fill-ink text-sm font-bold">
      다시 해보고 싶은 정도
    </text>
    <line
      v-if="layout.trace"
      :x1="layout.trace.from[0]"
      :y1="layout.trace.from[1]"
      :x2="layout.trace.to[0]"
      :y2="layout.trace.to[1]"
      stroke-dasharray="4 3"
      stroke-width="1.5"
      class="stroke-primary-800"
    />
    <g v-for="point in layout.points" :key="point.label">
      <circle :cx="point.x" :cy="point.y" :r="point.halo / 2" :class="HALO[point.tone]" />
      <circle :cx="point.x" :cy="point.y" r="6" :class="CORE[point.tone]" />
      <text
        :x="point.x + point.halo / 2 + 6"
        :y="point.y + 5"
        :class="[
          'text-label font-bold',
          point.labelTone === 'primary' ? 'fill-primary-800' : 'fill-ink',
        ]"
      >
        {{ point.label }}
      </text>
    </g>
  </svg>
</template>
