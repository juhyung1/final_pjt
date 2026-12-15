<script setup lang="ts">
import { computed } from 'vue'
import { scoreText } from '@/api/analyses'
import type { TimelinePoint } from '@/types/analysis'
import { cn } from '@/utils/cn'
import { barPercent, buildCompare, deltaText, sweepMode } from '@/utils/timelineCompare'
import { AXES } from '@/utils/timelineView'

// S-16 "이전 ↔ 지금" 나란히 비교. 가장 새 분석과 바로 앞 분석의 두 축 점수를 막대 두 줄로 보여 준다.
// 막대는 왼쪽에서 오른쪽으로 자란다(animate-bar-grow). 같은 값이 그래프 아래 표에 있어 막대는 스크린 리더에 숨긴다.
// 이전이 없으면(분석 1개) "이전 없음" 안내만, 점이 없으면 아무것도 그리지 않는다.
interface Props {
  points: TimelinePoint[]
}

const { points } = defineProps<Props>()

const compare = computed(() => buildCompare(points))
const reduced =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const grow = sweepMode(reduced) === 'sweep' ? 'animate-bar-grow' : ''

const rows = computed(() =>
  compare.value.axes.map((axis, i) => ({
    ...axis,
    label: AXES[i].label,
    colorClass: AXES[i].colorClass,
    deltaLabel: deltaText(axis.delta),
  })),
)
</script>

<template>
  <section v-if="compare.state !== 'empty'" class="flex flex-col gap-3" aria-label="이전과 지금 비교">
    <p v-if="compare.state === 'single'" class="m-0 text-sm text-ink-muted" role="status">
      이전 분석이 없어서 지금({{ compare.current?.label }}) 점수만 보여요.
    </p>
    <div v-for="row in rows" :key="row.key" class="flex flex-col gap-1">
      <div class="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span class="font-bold text-ink">{{ row.label }}</span>
        <span v-if="row.deltaLabel" :class="cn('font-bold', row.colorClass)">{{
          row.deltaLabel
        }}</span>
      </div>
      <template v-for="side in compare.state === 'multi' ? ['previous', 'current'] : ['current']" :key="side">
        <div class="flex items-center gap-2 text-xs text-ink-muted">
          <span class="w-20 flex-none truncate sm:w-24">
            {{ side === 'previous' ? '이전' : '지금' }} {{ (compare[side as 'previous' | 'current'])?.label }}
          </span>
          <div class="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-soft" aria-hidden="true">
            <div
              :class="
                cn(
                  'h-full rounded-full bg-current',
                  grow,
                  row.colorClass,
                  side === 'previous' && 'opacity-40',
                )
              "
              :style="{
                width: `${barPercent(side === 'previous' ? row.before : row.after)}%`,
              }"
            />
          </div>
          <span class="w-14 flex-none text-right tabular-nums text-ink">{{
            scoreText(side === 'previous' ? row.before : row.after)
          }}</span>
        </div>
      </template>
    </div>
  </section>
</template>
