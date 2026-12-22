<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { cn } from '@/utils/cn'
import { trendPaths, trendTicks, trendX, type HomeTrend } from '../homeTrend'

// 홈 직무 점수 선 그래프. 선은 늘어나는 SVG 로, 점·글자·읽기 창은 HTML 로 그려 폭이 바뀌어도 글자 크기가 그대로다.
// 화면에 처음 보일 때와 기간을 바꿀 때 선이 왼쪽부터 1.6초 동안 그려지고 점이 차례로 커진다(디자인 목업 v2).
// 마우스를 올리거나 초점을 두고 ←·→ 를 누르면 그날의 직무별 점수를 함께 보여 준다. 같은 값이 화면 낭독기용 표에도 있다.
interface Props {
  trend: HomeTrend
  colors: string[] // 직무 순서대로 글자색 클래스(선·점은 currentColor)
}

const { trend } = defineProps<Props>()

const LEVELS = [100, 75, 50, 25, 0]
const areaId = useId()
const plot = ref<HTMLElement | null>(null)
const active = ref<number | null>(null)
const xs = computed(() => trend.dates.map((_, i) => trendX(trend.dates, i)))
const ticks = computed(() => trendTicks(trend.dates))
const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`
const paths = computed(() => trend.series.map((series) => trendPaths(series.points)))
// 점은 선이 지나갈 즈음 커지게 가로 위치만큼 늦춘다(목업: 0.3초부터 1.3초에 걸쳐).
const dotDelay = (x: number) => `${Math.round(300 + x * 11)}ms`
const activeX = computed(() => (active.value === null ? 0 : (xs.value[active.value] ?? 0)))

watch(
  () => trend,
  () => (active.value = null),
)

// 화면 아래에 있으면 보일 때까지 그리기를 미룬다.
const isShown = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (!plot.value || typeof IntersectionObserver === 'undefined') {
    isShown.value = true
    return
  }
  observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return
    isShown.value = true
    observer?.disconnect()
  })
  observer.observe(plot.value)
})
onBeforeUnmount(() => observer?.disconnect())

function onPointerMove(event: PointerEvent) {
  const box = plot.value?.getBoundingClientRect()
  if (!box?.width || !xs.value.length) return
  const at = ((event.clientX - box.left) / box.width) * 100
  active.value = xs.value.reduce(
    (best, x, i) => (Math.abs(x - at) < Math.abs((xs.value[best] ?? 0) - at) ? i : best),
    0,
  )
}

function move(step: number) {
  const last = trend.dates.length - 1
  if (last < 0) return
  active.value = Math.min(last, Math.max(0, (active.value ?? last + (step > 0 ? 0 : 1)) + step))
}
</script>

<template>
  <div class="relative flex flex-col gap-2 pr-3 pl-8">
    <div
      ref="plot"
      class="relative h-44 sm:h-52"
      role="group"
      tabindex="0"
      aria-label="직무별 점수 변화 그래프. 왼쪽·오른쪽 화살표로 날짜를 옮겨요."
      @pointermove="onPointerMove"
      @pointerleave="active = null"
      @focus="active ??= trend.dates.length - 1"
      @blur="active = null"
      @keydown.left.prevent="move(-1)"
      @keydown.right.prevent="move(1)"
    >
      <div
        v-for="level in LEVELS"
        :key="level"
        :class="cn('absolute inset-x-0 border-t border-line-soft', level > 0 && 'border-dashed')"
        :style="{ top: `${100 - level}%` }"
        aria-hidden="true"
      >
        <span
          class="absolute -left-8 w-6 -translate-y-1/2 text-right font-component text-micro text-ink-muted tabular-nums"
          >{{ level }}</span
        >
      </div>
      <span
        v-if="active !== null"
        class="absolute inset-y-0 border-l border-dashed border-primary-600/50"
        :style="{ left: `${activeX}%` }"
        aria-hidden="true"
      />
      <div v-if="isShown" :key="trend.dates.join()" class="absolute inset-0" aria-hidden="true">
        <svg
          class="absolute inset-0 size-full animate-trend-area motion-reduce:animate-none"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <g v-for="(series, i) in trend.series" :key="series.id" :class="colors[i]">
            <linearGradient :id="`${areaId}-${i}`" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stop-color="currentColor" stop-opacity="0.1" />
              <stop offset="1" stop-color="currentColor" stop-opacity="0" />
            </linearGradient>
            <path
              v-for="path in paths[i]"
              :key="path.area"
              :d="path.area"
              :fill="`url(#${areaId}-${i})`"
            />
          </g>
        </svg>
        <svg
          class="absolute inset-0 size-full animate-trend-line overflow-visible motion-reduce:animate-none"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <g v-for="(series, i) in trend.series" :key="series.id" :class="colors[i]">
            <path
              v-for="path in paths[i]"
              :key="path.line"
              :d="path.line"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              vector-effect="non-scaling-stroke"
            />
          </g>
        </svg>
        <template v-for="(series, i) in trend.series" :key="series.id">
          <template v-for="(point, j) in series.points" :key="point.date">
            <span
              v-if="point.score !== null"
              :class="
                cn(
                  'absolute size-1.5 -translate-1/2 animate-trend-dot rounded-full motion-reduce:animate-none',
                  colors[i],
                  j === active ? 'size-3 border-3 border-current bg-surface' : 'bg-current',
                )
              "
              :style="{
                left: `${xs[j]}%`,
                top: `${100 - point.score}%`,
                animationDelay: dotDelay(xs[j] ?? 0),
              }"
            />
          </template>
        </template>
      </div>
      <div
        v-if="active !== null"
        :class="
          cn(
            'pointer-events-none absolute top-0 z-10 flex w-44 flex-col gap-1 rounded-chip bg-ink px-3 py-2 text-xs text-white',
            activeX > 50 ? '-translate-x-full -ml-3' : 'ml-3',
          )
        "
        :style="{ left: `${activeX}%` }"
        aria-live="polite"
      >
        <span class="text-white/70">{{ shortDate(trend.dates[active] ?? '') }}</span>
        <span v-for="(series, i) in trend.series" :key="series.id" class="flex items-center gap-2">
          <span :class="cn('h-0.5 w-3 shrink-0 bg-current', colors[i])" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate text-white/70">{{ series.name }}</span>
          <b class="font-component tabular-nums">{{ series.points[active]?.score ?? '–' }}</b>
        </span>
      </div>
    </div>
    <div class="relative h-4 font-component text-micro text-ink-muted" aria-hidden="true">
      <span
        v-for="tick in ticks"
        :key="tick.date"
        class="absolute -translate-x-1/2"
        :style="{ left: `${tick.x}%` }"
        >{{ shortDate(tick.date) }}</span
      >
    </div>
    <!-- 표는 sr-only 의 1px 폭을 무시하고 늘어나 화면을 넓히므로 상자로 감싼다 -->
    <div class="sr-only">
      <table>
        <caption>
          직무별 점수 변화
        </caption>
        <thead>
          <tr>
            <th scope="col">날짜</th>
            <th v-for="series in trend.series" :key="series.id" scope="col">{{ series.name }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(date, j) in trend.dates" :key="date">
            <th scope="row">{{ date }}</th>
            <td v-for="series in trend.series" :key="series.id">
              {{ series.points[j]?.score ?? '근거 부족' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
