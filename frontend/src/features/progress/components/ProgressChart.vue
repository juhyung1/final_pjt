<script setup lang="ts">
import { computed } from 'vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { barHitArea, barPath, CHART, CHART_COMPACT, plotPoints, shortDateLabel } from '../points'
import { cn } from '@/utils/cn'
import type { PlotPoint, ProgressTab } from '../types/progress'

// Figma "진행 그래프"(852×523)의 좌표에 날짜마다 따로 선 막대를 그린다. 선이나 누적으로 이으면
// 기록이 없는 날에도 이어지거나 오르내리는 것처럼 보여, 그날의 값만 막대 높이와 글자로 보여 준다.
// 막대 가로 위치는 실제 날짜 간격에 비례해서 기록이 없는 기간은 빈 공간으로 남는다.
// 640px 미만에서는 휴대폰 폭에 맞춘 좌표(CHART_COMPACT)와 짧은 날짜로 그려 글자가 작아지지 않게 한다.
interface Props {
  tab: ProgressTab
  points: PlotPoint[]
  yMax: number
  selectedDate: string
}

const { tab, points, yMax } = defineProps<Props>()
defineEmits<{ (e: 'select', date: string): void }>()

const isCompact = useMediaQuery('(max-width: 639px)')
const box = computed(() => (isCompact.value ? CHART_COMPACT : CHART))
const plotted = computed(() => (isCompact.value ? plotPoints(points, yMax, CHART_COMPACT) : points))

const ticks = computed(() =>
  Array.from({ length: 6 }, (_, i) => ({
    value: (yMax / 5) * i,
    y: box.value.zeroY - ((box.value.zeroY - box.value.topY) / 5) * i,
  })),
)
const valueLabel = (value: number) => (tab === 'activity' ? `${value}건` : `${value}점`)
</script>

<template>
  <svg
    :viewBox="`0 0 ${box.width} ${box.height}`"
    class="w-full rounded-lg border border-line bg-white min-[1440px]:w-auto min-[1440px]:min-w-0 min-[1440px]:flex-1"
    role="group"
    aria-label="진행 그래프"
  >
    <text x="17" y="38" class="fill-ink font-heading text-title-lg">
      {{ tab === 'activity' ? '날짜별 기록 수' : '다시 하고 싶은 정도' }}
    </text>
    <text x="17" y="59" class="fill-ink-soft text-label">
      {{ tab === 'activity' ? '그날 남긴 경험 기록 건수' : '날짜별 평균 점수(1~5)' }}
    </text>
    <g v-for="tick in ticks" :key="tick.y">
      <line :x1="box.left" :x2="box.right" :y1="tick.y" :y2="tick.y" class="stroke-line-card" />
      <text :x="isCompact ? 14 : 26" :y="tick.y + 4" class="fill-ink-soft text-xs font-bold">
        {{ tick.value }}
      </text>
    </g>
    <g v-for="p in plotted" :key="`${tab}-${p.date}`" class="animate-dot-in">
      <path
        :d="barPath(p, box)"
        :class="cn(p.date === selectedDate ? 'fill-primary-600' : 'fill-primary-100')"
      />
      <text :x="p.x" :y="p.y - 8" text-anchor="middle" class="fill-ink text-label font-semibold">
        {{ valueLabel(p.value) }}
      </text>
      <text :x="p.x" :y="box.zeroY + 26" text-anchor="middle" class="fill-ink-soft text-label">
        {{ isCompact ? shortDateLabel(p.date) : p.label }}
      </text>
      <rect
        v-bind="barHitArea(p, box)"
        fill="transparent"
        class="cursor-pointer"
        role="button"
        tabindex="0"
        :aria-label="`${p.label} ${valueLabel(p.value)} 선택`"
        :aria-pressed="p.date === selectedDate"
        @click="$emit('select', p.date)"
        @keydown.enter.prevent="$emit('select', p.date)"
        @keydown.space.prevent="$emit('select', p.date)"
      />
    </g>
  </svg>
</template>
