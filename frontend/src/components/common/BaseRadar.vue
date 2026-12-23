<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSeenOnce } from '@/composables/useSeenOnce'
import { useTweenedValues } from '@/composables/useTweenedValues'
import { cn } from '@/utils/cn'
import { radarPoint, radarPolygon } from '@/utils/radar'

// 레이더 그래프(축 3개 이상). 모양만 그리고 숫자는 부르는 화면이 옆에 글로 적는다. 축 이름을 누르거나 올리면 v-model:active 가 바뀐다.
// 값은 0~1 이고 series 는 두 개까지(첫째 파랑, 둘째 잉크 점선)다.
// 처음 보일 때 가운데에서 펼쳐지고, 값이 바뀌면 이전 모양에서 새 모양으로 이어진다(useTweenedValues).
interface Props {
  axes: string[]
  series: { label: string; values: number[] }[]
  /** 격자 칸 수 */
  rings?: number
  label: string
}

const { axes, series, rings = 4, label } = defineProps<Props>()
const active = defineModel<number>('active', { default: 0 })

const R = 88
const LABEL_R = R + 16
const MAX_NAME = 9
const labels = computed(() =>
  axes.map((name, i) => {
    const { x, y } = radarPoint(i, axes.length, 1, LABEL_R)
    return {
      name,
      short: name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1)}…` : name,
      x,
      y: y + 4,
      anchor: Math.abs(x) < 8 ? 'middle' : x > 0 ? 'start' : 'end',
    }
  }),
)
const spokes = computed(() => axes.map((_, i) => radarPoint(i, axes.length, 1, R)))
const grid = computed(() =>
  Array.from({ length: rings }, (_, i) =>
    radarPolygon(
      axes.map(() => (i + 1) / rings),
      R,
    ),
  ),
)
const SHAPES = [
  'fill-primary-600/15 stroke-primary-600',
  'fill-ink/5 stroke-ink [stroke-dasharray:4_3]',
]

const svg = ref<SVGSVGElement | null>(null)
const shown = useTweenedValues(() => series.map((s) => s.values), useSeenOnce(svg))
const dot = (values: number[]) =>
  radarPoint(active.value, axes.length, values[active.value] ?? 0, R)
</script>

<template>
  <svg
    ref="svg"
    viewBox="-180 -125 360 250"
    class="w-full max-w-110"
    role="group"
    :aria-label="label"
  >
    <polygon v-for="points in grid" :key="points" :points="points" class="fill-none stroke-line" />
    <line
      v-for="(p, i) in spokes"
      :key="i"
      x1="0"
      y1="0"
      :x2="p.x"
      :y2="p.y"
      :class="i === active ? 'stroke-primary-600' : 'stroke-line'"
    />
    <template v-for="(values, i) in shown" :key="i">
      <polygon :points="radarPolygon(values, R)" stroke-width="2" :class="SHAPES[i]" />
      <circle
        r="4"
        :cx="dot(values).x"
        :cy="dot(values).y"
        :class="i === 0 ? 'fill-primary-600' : 'fill-ink'"
      />
    </template>
    <g
      v-for="(axis, i) in labels"
      :key="axis.name"
      role="button"
      tabindex="0"
      class="cursor-pointer outline-none"
      :aria-label="`${axis.name} 값 보기`"
      :aria-pressed="i === active"
      @mouseenter="active = i"
      @focus="active = i"
      @click="active = i"
    >
      <title>{{ axis.name }}</title>
      <text
        :x="axis.x"
        :y="axis.y"
        :text-anchor="axis.anchor"
        :class="cn('text-xs', i === active ? 'fill-primary-600 font-semibold' : 'fill-ink-soft')"
      >
        {{ axis.short }}
      </text>
    </g>
  </svg>
</template>
