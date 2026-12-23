<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useSeenOnce } from '@/composables/useSeenOnce'
import type { TimelinePoint } from '@/types/analysis'
import { cn } from '@/utils/cn'
import { sweepMode } from '@/utils/timelineCompare'
import {
  AXES,
  CHART,
  buildMarkerGlyphs,
  buildSeries,
  buildTicks,
  chartLabel,
  diamond,
  yOf,
} from '@/utils/timelineView'

// S-16 선 그래프(SVG)와 범례. 해 본 정도는 실선·동그라미, 다시 하고 싶은 정도는 점선·마름모다.
// 색만으로 구분하지 않도록 모양도 다르다. 같은 값이 아래 표에 있어서 그림은 스크린 리더에 대체 글만 준다.
// 선·점은 stroke-current·fill-current 라서 그룹의 글자색(text-primary-600 등)을 따른다.
interface Props {
  points: TimelinePoint[]
  jobRoleName?: string
}

const { points, jobRoleName = '' } = defineProps<Props>()

// 그래프는 화면에 처음 보일 때만 한 번 왼쪽에서 오른쪽으로 펼쳐지고(선·점선·점 모두), 직무가 바뀌어 다시 그릴 때는 나타나기만 한다.
// 움직임 줄이기 설정이면 처음부터 끝 모양으로 둔다(sweepMode).
const reduced =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const lineMotion = ref<'draw' | 'fade'>(sweepMode(reduced) === 'sweep' ? 'draw' : 'fade')
watch(
  () => jobRoleName,
  () => {
    lineMotion.value = 'fade'
  },
)

const svg = ref<SVGSVGElement | null>(null)
const isSeen = useSeenOnce(svg)

const series = computed(() => buildSeries(points))
const ticks = computed(() => buildTicks(points))
const markers = computed(() => buildMarkerGlyphs(points))
const label = computed(() => chartLabel(points, jobRoleName))
</script>

<template>
  <div>
    <svg
      ref="svg"
      class="mx-auto block h-auto w-full max-w-110"
      :viewBox="`0 0 ${CHART.width} ${CHART.height}`"
      role="img"
      :aria-label="label"
      focusable="false"
    >
      <g aria-hidden="true">
        <template v-for="level in [0, 50, 100]" :key="level">
          <line
            :x1="CHART.padLeft"
            :x2="CHART.width - CHART.padRight"
            :y1="yOf(level)"
            :y2="yOf(level)"
            :class="level === 50 ? 'stroke-ink-faint' : 'stroke-line'"
            :stroke-dasharray="level === 50 ? '2 3' : undefined"
            stroke-width="1"
          />
          <text
            :x="CHART.padLeft - 5"
            :y="yOf(level) + 3"
            text-anchor="end"
            font-size="11"
            class="fill-ink-muted"
          >
            {{ level }}
          </text>
        </template>
        <text
          v-for="tick in ticks"
          :key="tick.key"
          :x="tick.x"
          :y="CHART.axisLabelY"
          :text-anchor="tick.anchor"
          font-size="11"
          class="fill-ink-muted"
        >
          {{ tick.text }}
        </text>
      </g>

      <g
        v-for="s in series"
        :key="`${jobRoleName}-${s.axis.key}`"
        :class="
          cn(
            'print:animate-none',
            isSeen && (lineMotion === 'draw' ? 'animate-sweep-x' : 'animate-dot-in'),
            s.axis.colorClass,
          )
        "
        aria-hidden="true"
      >
        <polyline
          v-for="(segment, i) in s.segments"
          :key="i"
          :points="segment"
          fill="none"
          class="stroke-current"
          stroke-width="2"
          :stroke-dasharray="s.axis.dash || undefined"
        />
        <template v-for="dot in s.dots" :key="dot.key">
          <circle
            v-if="s.axis.shape === 'circle'"
            :cx="dot.x"
            :cy="dot.y"
            r="3.5"
            stroke-width="1.5"
            :class="cn('stroke-current', dot.hollow ? 'fill-white' : 'fill-current')"
          />
          <polygon
            v-else
            :points="diamond(dot.x, dot.y)"
            stroke-width="1.5"
            :class="cn('stroke-current', dot.hollow ? 'fill-white' : 'fill-current')"
          />
        </template>
      </g>

      <g aria-hidden="true">
        <text
          v-for="m in markers"
          :key="m.key"
          :x="m.x"
          :y="CHART.markerY"
          text-anchor="middle"
          :font-size="m.current ? 14 : 10"
          :class="m.current ? 'fill-ink font-bold' : 'fill-ink-faint'"
        >
          {{ m.glyph }}
        </text>
      </g>
    </svg>

    <ul
      class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted"
      aria-label="그래프 보는 법"
    >
      <li><span :class="AXES[0].colorClass">●</span> 해 본 정도 (실선)</li>
      <li><span :class="AXES[1].colorClass">◆</span> 다시 하고 싶은 정도 (점선)</li>
      <li><span class="text-ink-soft">○ ◇</span> 속이 빈 점: 그 뒤 기록이 바뀌었어요</li>
      <li>
        <span class="text-ink-soft">▲</span> 실험 시작 <span class="text-ink-soft">★</span> 실험
        완료
      </li>
    </ul>
  </div>
</template>
