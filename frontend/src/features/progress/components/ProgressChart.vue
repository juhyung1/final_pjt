<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { CHART, CHART_COMPACT, plotPoints, shortDateLabel } from '../points'
import { cn } from '@/utils/cn'
import type { PlotPoint, ProgressTab } from '../types/progress'

// Figma "진행 그래프"(852×523): 눈금 0~yMax 6줄, 점 사이를 잇는 선, 고른 점의 안내선·값 말풍선, 날짜 라벨.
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
// 값 말풍선(폭 79)이 오른쪽 끝을 넘지 않게 당긴다
const bubbleX = (x: number) => Math.min(x - 23, box.value.width - 79 - 6)

const ticks = computed(() =>
  Array.from({ length: 6 }, (_, i) => ({
    value: (yMax / 5) * i,
    y: box.value.zeroY - ((box.value.zeroY - box.value.topY) / 5) * i,
  })),
)
// 선은 화면이 처음 열릴 때만 한 번 그려지고, 탭을 바꿔 다시 그릴 때는 이전처럼 부드럽게 나타나기만 한다.
const lineMotion = ref<'draw' | 'fade'>('draw')
watch(
  () => tab,
  () => {
    lineMotion.value = 'fade'
  },
)
const path = computed(() => plotted.value.map((p) => `${p.x},${p.y}`).join(' '))
const unit = (value: number, tab: ProgressTab) => (tab === 'activity' ? `${value}건` : `${value}점`)
</script>

<template>
  <svg
    :viewBox="`0 0 ${box.width} ${box.height}`"
    class="w-full rounded-lg border border-line bg-white min-[1440px]:w-auto min-[1440px]:min-w-0 min-[1440px]:flex-1"
    role="group"
    aria-label="진행 그래프"
  >
    <text x="17" y="38" class="fill-ink font-heading text-title-lg">기록이 쌓인 시점</text>
    <text x="17" y="59" class="fill-ink-soft text-label">
      {{ tab === 'activity' ? '기록 누적 건수' : '다시 하고 싶은 정도 평균 점수(1~5)' }}
    </text>
    <g v-for="tick in ticks" :key="tick.y">
      <line :x1="box.left" :x2="box.right" :y1="tick.y" :y2="tick.y" class="stroke-line-card" />
      <text :x="isCompact ? 14 : 26" :y="tick.y + 4" class="fill-ink-soft text-xs font-bold">
        {{ tick.value }}
      </text>
    </g>
    <polyline
      v-if="points.length > 1"
      :key="tab"
      :points="path"
      pathLength="1"
      fill="none"
      stroke-width="3.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      :class="
        cn(lineMotion === 'draw' ? 'animate-line-draw' : 'animate-dot-in', 'stroke-primary-600')
      "
    />
    <g v-for="p in plotted" :key="`${tab}-${p.date}`" class="animate-dot-in">
      <template v-if="p.date === selectedDate">
        <line :x1="p.x" :x2="p.x" :y1="p.y" :y2="box.zeroY" class="stroke-primary-300" />
        <rect :x="bubbleX(p.x)" :y="p.y - 45" width="79" height="31" rx="7" class="fill-ink" />
        <text :x="bubbleX(p.x) + 10" :y="p.y - 25" class="fill-white text-label font-semibold">
          {{ unit(p.value, tab) }}
        </text>
      </template>
      <circle
        :cx="p.x"
        :cy="p.y"
        r="16"
        :class="p.date === selectedDate ? 'fill-primary-100' : 'fill-point-halo'"
      />
      <circle
        :cx="p.x"
        :cy="p.y"
        r="7"
        :class="p.date === selectedDate ? 'fill-primary-600' : 'fill-purple-300'"
      />
      <text :x="p.x" :y="box.zeroY + 26" text-anchor="middle" class="fill-ink-soft text-label">
        {{ isCompact ? shortDateLabel(p.date) : p.label }}
      </text>
      <rect
        :x="p.x - 20"
        :y="p.y - 22"
        width="40"
        height="44"
        fill="transparent"
        class="cursor-pointer"
        role="button"
        tabindex="0"
        :aria-label="`${p.label} ${unit(p.value, tab)} 선택`"
        :aria-pressed="p.date === selectedDate"
        @click="$emit('select', p.date)"
        @keydown.enter.prevent="$emit('select', p.date)"
        @keydown.space.prevent="$emit('select', p.date)"
      />
    </g>
  </svg>
</template>
