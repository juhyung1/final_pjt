<script setup lang="ts">
import { computed, ref } from 'vue'
import { cn } from '@/utils/cn'
import type { AdminDashboardDay } from '@/types/admin'
import { callPoints, chartTop, formatCount, shortDate } from '../adminDashboardText'

// 최근 7일 AI 호출 수 선 그래프. 선은 늘어나는 SVG, 점·글자는 HTML 이라 폭이 바뀌어도 글자 크기가 그대로다(홈 점수 그래프와 같은 방식).
// 마우스를 올리거나 초점을 두고 ←·→ 를 누르면 그날의 건수가 보인다. 같은 값이 화면 낭독기용 목록에도 있다.
interface Props {
  days: AdminDashboardDay[]
}

const { days } = defineProps<Props>()

const points = computed(() => callPoints(days))
const line = computed(() => points.value.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(' '))
const levels = computed(() => {
  const top = chartTop(Math.max(0, ...days.map((day) => day.calls)))
  return [top, top / 2, 0]
})
const active = ref<number | null>(null)
const current = computed(() => (active.value === null ? undefined : points.value[active.value]))

function move(step: number) {
  const last = days.length - 1
  active.value = Math.min(last, Math.max(0, (active.value ?? last) + step))
}
</script>

<template>
  <div class="flex flex-col gap-2 pt-2 pr-3 pl-10">
    <div
      class="relative h-44"
      role="group"
      tabindex="0"
      aria-label="최근 7일 AI 호출 수 그래프. 왼쪽·오른쪽 화살표로 날짜를 옮겨요."
      @pointerleave="active = null"
      @focus="active ??= days.length - 1"
      @blur="active = null"
      @keydown.left.prevent="move(-1)"
      @keydown.right.prevent="move(1)"
    >
      <div
        v-for="(level, i) in levels"
        :key="level"
        :class="cn('absolute inset-x-0 border-t border-line-soft', level > 0 && 'border-dashed')"
        :style="{ top: `${i * 50}%` }"
        aria-hidden="true"
      >
        <span
          class="absolute -left-10 w-8 -translate-y-1/2 text-right font-component text-micro text-ink-muted tabular-nums"
          >{{ formatCount(level) }}</span
        >
      </div>
      <svg
        class="absolute inset-0 size-full overflow-visible text-primary-600"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          :d="line"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          vector-effect="non-scaling-stroke"
        />
      </svg>
      <!-- 점마다 세로로 긴 칸이 마우스를 받는다: 작은 점을 정확히 맞추지 않아도 된다 -->
      <span
        v-for="(point, i) in points"
        :key="point.date"
        class="absolute inset-y-0 w-1/7 -translate-x-1/2"
        :style="{ left: `${point.x}%` }"
        aria-hidden="true"
        @pointerenter="active = i"
      >
        <span
          :class="
            cn(
              'absolute left-1/2 size-1.5 -translate-1/2 rounded-full bg-primary-600',
              i === active && 'size-3 border-3 border-primary-600 bg-surface',
            )
          "
          :style="{ top: `${point.y}%` }"
        />
      </span>
      <p
        v-if="current"
        :class="
          cn(
            'pointer-events-none absolute z-10 rounded-chip bg-ink px-3 py-2 text-xs whitespace-nowrap text-white',
            current.x > 50 ? '-translate-x-full -ml-3' : 'ml-3',
          )
        "
        :style="{ left: `${current.x}%`, top: `${Math.min(current.y, 70)}%` }"
        aria-live="polite"
      >
        {{ shortDate(current.date) }}
        <b class="font-component">{{ formatCount(current.calls) }}회</b>
      </p>
    </div>
    <div class="relative h-4 font-component text-micro text-ink-muted" aria-hidden="true">
      <span
        v-for="point in points"
        :key="point.date"
        class="absolute -translate-x-1/2"
        :style="{ left: `${point.x}%` }"
        >{{ shortDate(point.date) }}</span
      >
    </div>
    <ul class="sr-only" aria-label="일별 AI 호출 수">
      <li v-for="day in days" :key="day.date">
        {{ shortDate(day.date) }} {{ formatCount(day.calls) }}회
      </li>
    </ul>
  </div>
</template>
