<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { monthTitle, monthWeeks } from '@/utils/calendar'
import { cn } from '@/utils/cn'
import type { CalendarMark } from '@/types/common'

// Figma "달력 / 월간": 흰 카드(안쪽 20, 간격 12, 모서리 12). 위에 "‹ 2026년 12월 ›"(제목 양옆의 테두리·바탕 없는 화살표), 요일 줄(월요일 시작),
// 날짜 칸(높이 84, 간격 4, 모서리 8)과 아래 범례. 날짜 칸은 눌러서 고르고, 고른 칸은 primary 테두리와 연한 파랑 바탕이다.
// marks 는 날짜별 표시(칸 안 한 줄 칩)다. 두 개까지만 그리고 더 있으면 "+n" 으로 줄인다.
// minMonth 를 주면 그 달보다 앞으로는 가지 않는다(‹ 가 눌리지 않는다). disabled 대신 aria-disabled 로 둬 초점이 빠지지 않게 한다.
interface Props {
  month: string // 'YYYY-MM'
  marks: Record<string, CalendarMark[]>
  legend?: CalendarMark[]
  loading?: boolean
  /** 'YYYY-MM' */
  minMonth?: string
  /** 옆 칸에 두는 작은 달력. 날짜 칸을 줄이고 표시는 점으로 그린다(글자는 aria-label 로 읽는다) */
  compact?: boolean
}

const {
  month,
  marks,
  legend = [],
  loading = false,
  minMonth = '',
  compact = false,
} = defineProps<Props>()
const emit = defineEmits<{ (e: 'move', delta: number): void }>()
const selected = defineModel<string>('selected', { default: '' })

const hasPrevious = computed(() => month > minMonth)
function movePrevious() {
  if (hasPrevious.value) emit('move', -1)
}
const ARROW =
  'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-2xl leading-none text-text-muted transition-colors duration-fast ease-out-soft hover:text-primary-600 aria-disabled:cursor-default aria-disabled:opacity-30 aria-disabled:hover:text-text-muted'

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']
const MAX_MARKS = 2
const weeks = computed(() => monthWeeks(month))

// 달이 바뀌면 날짜 칸이 진행 방향으로 8px 밀리며 바뀐다(다음 달은 오른쪽에서, 이전 달은 왼쪽에서). 'YYYY-MM' 은 문자열 비교가 곧 시간순이다.
// watch 는 화면을 다시 그리기 전에 돌아서 이 방향이 새 달이 들어오는 전환에 이미 반영돼 있다.
const direction = ref<'next' | 'prev'>('next')
watch(
  () => month,
  (now, before) => {
    direction.value = now >= before ? 'next' : 'prev'
  },
)

const CHIP_TONES = {
  danger: 'bg-danger-50 text-danger-700',
  primary: 'bg-primary-50 text-primary-800',
  warning: 'bg-warning-50 text-warning-600',
} as const
const DOT_TONES = {
  danger: 'bg-danger-600',
  primary: 'bg-primary-600',
  warning: 'bg-warning-600',
} as const
</script>

<template>
  <section
    :class="
      cn(
        'flex flex-col gap-3 rounded-lg border border-border bg-surface',
        compact ? 'p-3.5' : 'p-5',
      )
    "
    :aria-busy="loading || undefined"
  >
    <!-- 제목 칸 너비를 고정해 "1월"과 "12월"에서 화살표 자리가 같다 -->
    <header class="flex items-center justify-center gap-1">
      <button
        type="button"
        :class="ARROW"
        aria-label="이전 달"
        :aria-disabled="!hasPrevious || undefined"
        @click="movePrevious"
      >
        <span aria-hidden="true">‹</span>
      </button>
      <h2
        :class="
          cn('text-center font-heading text-text', compact ? 'w-28 text-title-sm' : 'w-36 text-xl')
        "
      >
        {{ monthTitle(month) }}
      </h2>
      <button type="button" :class="ARROW" aria-label="다음 달" @click="$emit('move', 1)">
        <span aria-hidden="true">›</span>
      </button>
    </header>

    <div class="grid grid-cols-7" aria-hidden="true">
      <span
        v-for="day in WEEKDAYS"
        :key="day"
        class="text-center text-xs font-semibold text-text-muted"
      >
        {{ day }}
      </span>
    </div>

    <Transition :name="`slide-${direction}`" mode="out-in">
      <div :key="month" class="flex flex-col gap-1" role="grid" :aria-label="monthTitle(month)">
        <div v-for="(week, w) in weeks" :key="w" class="grid grid-cols-7 gap-1" role="row">
          <template v-for="(date, d) in week" :key="d">
            <span v-if="!date" :class="compact ? 'h-10' : 'h-21'" role="gridcell" />
            <button
              v-else
              type="button"
              role="gridcell"
              :class="
                cn(
                  'flex h-21 min-w-0 cursor-pointer flex-col items-stretch gap-1 overflow-hidden rounded-md border p-2 text-left transition-colors duration-fast ease-out-soft',
                  compact && 'h-10 items-center justify-center gap-0.5 border-transparent p-0',
                  selected === date
                    ? 'border-primary-600 bg-primary-50'
                    : compact
                      ? 'bg-surface hover:bg-neutral-50'
                      : 'border-border bg-surface hover:bg-neutral-50',
                )
              "
              :aria-pressed="selected === date"
              :aria-label="`${monthTitle(month)} ${Number(date.slice(8))}일${marks[date]?.length ? ', ' + marks[date].map((m) => m.text).join(', ') : ''}`"
              @click="selected = date"
            >
              <span
                :class="
                  cn(
                    'text-sm',
                    selected === date ? 'font-bold text-primary-700' : 'font-semibold text-text',
                  )
                "
              >
                {{ Number(date.slice(8)) }}
              </span>
              <span
                v-if="compact"
                :class="
                  cn('size-1.5 rounded-full', marks[date]?.[0] && DOT_TONES[marks[date][0].tone])
                "
              />
              <template v-else>
                <span
                  v-for="mark in (marks[date] ?? []).slice(0, MAX_MARKS)"
                  :key="mark.text"
                  :class="
                    cn(
                      'truncate rounded-sm px-1.5 py-0.5 text-micro font-semibold',
                      CHIP_TONES[mark.tone],
                    )
                  "
                >
                  {{ mark.text }}
                </span>
              </template>
            </button>
          </template>
        </div>
      </div>
    </Transition>

    <ul v-if="legend.length" class="flex flex-wrap items-center gap-4">
      <li
        v-for="item in legend"
        :key="item.text"
        class="flex items-center gap-1 text-xs text-text-muted"
      >
        <span :class="cn('size-2 rounded-full', DOT_TONES[item.tone])" aria-hidden="true" />
        {{ item.text }}
      </li>
    </ul>
  </section>
</template>
