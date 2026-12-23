<script setup lang="ts">
import { computed, ref } from 'vue'
import { calendarMonths, monthRecords } from '@/api/challengeStreak'
import BaseMonthHeader from '@/components/common/BaseMonthHeader.vue'
import type { CalendarDay, CalendarWeek, MonthDay } from '@/types/challenge'
import { clampMonth, monthTitle, shiftMonth } from '@/utils/calendar'
import { cn } from '@/utils/cn'

// S-27 기록 현황 달력(JL13). 12/23 부터 기간 전체 대신 한 달씩 보인다. 월요일 시작 7열.
// 기록한 날은 파란 칸이고 이어진 날은 붙여서 연속이 보인다. 오늘은 테두리, 오늘 이후와 기간 밖 날짜는 흐리게.
// 칸은 누르는 요소가 아니라서 날짜를 고르는 BaseMonthCalendar 대신 머리글(BaseMonthHeader)만 같이 쓴다.
interface Props {
  weeks: CalendarWeek[]
  today: string
}

const { weeks, today } = defineProps<Props>()

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']

// 처음에는 이번 달. 시작 전이면 첫 달, 끝났으면 마지막 달이다. 챌린지 기간이 있는 달로만 움직인다.
const months = computed(() => calendarMonths(weeks))
const picked = ref('')
const month = computed(() => {
  if (!months.value) return ''
  const { first, last } = months.value
  const wanted = clampMonth(picked.value || today.slice(0, 7), first)
  return wanted > last ? last : wanted
})
const caption = computed(() => `${monthTitle(month.value)} 기록한 날 달력`)
const rows = computed(() => monthRecords(weeks, month.value))

const isRecorded = (row: (MonthDay | null)[], col: number) => (row[col]?.record?.recorded ?? 0) > 0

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
  <div v-if="months" class="flex min-w-0 flex-col gap-1">
    <BaseMonthHeader
      compact
      heading="h3"
      :month="month"
      :min-month="months.first"
      :max-month="months.last"
      @move="picked = shiftMonth(month, $event)"
    />
    <table
      class="w-full table-fixed border-separate border-spacing-x-0 border-spacing-y-1 text-center"
    >
      <caption class="sr-only" aria-live="polite">
        {{
          caption
        }}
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
        <tr v-for="(row, index) in rows" :key="index">
          <td v-for="(cell, col) in row" :key="col" class="p-0">
            <div
              v-if="cell?.record"
              :class="
                cn(
                  'relative flex h-8 items-center justify-center text-xs text-ink tabular-nums',
                  cell.record.recorded > 0 && 'bg-primary-600 font-bold text-white',
                  cell.record.recorded > 0 && !isRecorded(row, col - 1) && 'rounded-l-full',
                  cell.record.recorded > 0 && !isRecorded(row, col + 1) && 'rounded-r-full',
                  cell.record.isFuture && 'text-ink-muted opacity-60',
                )
              "
            >
              <span
                v-if="cell.record.isToday"
                class="absolute inset-y-0 left-1/2 w-8 -translate-x-1/2 rounded-full border-2 border-ink"
                aria-hidden="true"
              ></span>
              <span aria-hidden="true">{{ Number(cell.date.slice(8)) }}</span>
              <span class="sr-only">{{ describe(cell.record) }}</span>
            </div>
            <!-- 챌린지 기간 밖 날짜 -->
            <div
              v-else-if="cell"
              class="flex h-8 items-center justify-center text-xs text-ink-faint tabular-nums"
              aria-hidden="true"
            >
              {{ Number(cell.date.slice(8)) }}
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
