<script setup lang="ts">
import { computed } from 'vue'
import { dateOf, visibleWeekRange } from '@/api/challengeStreak'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { useRememberedFlag } from '@/composables/useRememberedFlag'
import type { CalendarDay, CalendarWeek } from '@/types/challenge'
import { cn } from '@/utils/cn'

// S-27 기록 현황의 기간 달력(JL13). 월요일 시작 7열. 기록한 날은 파란 칸이고 이어진 날은 붙여서 연속이 보인다.
// 오늘은 테두리, 오늘 이후와 기간 밖 날짜는 흐리게. 칸은 누르는 요소가 아니다. 계산은 api/challengeStreak.ts 가 한다.
interface Props {
  weeks: CalendarWeek[]
  today: string
}

const { weeks, today } = defineProps<Props>()

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']

const expanded = useRememberedFlag('record-calendar-expanded')
const range = computed(() => visibleWeekRange(weeks, today))
const shown = computed(() =>
  expanded.value || !range.value.collapsible
    ? weeks
    : weeks.slice(range.value.from, range.value.to),
)
const hiddenWeeks = computed(() => weeks.length - shown.value.length)

/** 날짜 글자. 달이 바뀌는 1일에만 "12/1"처럼 달을 붙인다. */
function dayText(date: string): string {
  const day = Number(date.slice(8, 10))
  return day === 1 ? `${Number(date.slice(5, 7))}/1` : String(day)
}

/** 기간 밖 칸(null)의 날짜. 같은 줄에 있는 기간 안 칸에서 며칠 떨어졌는지로 구한다. */
function outsideText(row: CalendarWeek, col: number): string {
  const base = row.findIndex((cell) => cell !== null)
  const cell = row[base]
  return cell ? dayText(dateOf(cell.day + col - base)) : ''
}

const isRecorded = (row: CalendarWeek, col: number) => (row[col]?.recorded ?? 0) > 0

function describe(cell: CalendarDay): string {
  const date = `${Number(cell.date.slice(5, 7))}월 ${Number(cell.date.slice(8, 10))}일`
  const parts = [date]
  if (cell.isToday) parts.push('오늘')
  if (cell.recorded > 0) parts.push(`기록 ${cell.recorded}건, 하루로 계산`)
  else if (cell.future > 0) parts.push(`오늘 이후 날짜라 인증 ${cell.future}건은 세지 않아요`)
  else parts.push(cell.isFuture ? '아직 오지 않은 날' : '기록 없음')
  return parts.join(', ')
}
</script>

<template>
  <div class="flex min-w-0 flex-col items-start gap-2">
    <table
      class="w-full table-fixed border-separate border-spacing-x-0 border-spacing-y-1 text-center"
    >
      <caption class="sr-only">
        챌린지 기간의 기록한 날 달력
      </caption>
      <thead>
        <tr>
          <th
            v-for="name in WEEKDAYS"
            :key="name"
            class="py-1 text-xs font-medium text-ink-muted"
            scope="col"
          >
            {{ name }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in shown" :key="index">
          <td v-for="(cell, col) in row" :key="col" class="p-0">
            <div
              v-if="cell"
              :class="
                cn(
                  'relative flex h-8 items-center justify-center text-xs text-ink tabular-nums',
                  cell.recorded > 0 && 'bg-primary-600 font-bold text-white',
                  cell.recorded > 0 && !isRecorded(row, col - 1) && 'rounded-l-full',
                  cell.recorded > 0 && !isRecorded(row, col + 1) && 'rounded-r-full',
                  cell.isFuture && 'text-ink-muted opacity-60',
                )
              "
            >
              <span
                v-if="cell.isToday"
                class="absolute inset-y-0 left-1/2 w-8 -translate-x-1/2 rounded-full border-2 border-ink"
                aria-hidden="true"
              ></span>
              <span aria-hidden="true">{{ dayText(cell.date) }}</span>
              <span class="sr-only">{{ describe(cell) }}</span>
            </div>
            <div
              v-else
              class="flex h-8 items-center justify-center text-xs text-ink-faint"
              aria-hidden="true"
            >
              {{ outsideText(row, col) }}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <BaseTextButton
      v-if="range.collapsible"
      class="underline"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ expanded ? '먼 주 접기' : `전체 기간 펼치기 (${hiddenWeeks}주 더)` }}
    </BaseTextButton>
  </div>
</template>
