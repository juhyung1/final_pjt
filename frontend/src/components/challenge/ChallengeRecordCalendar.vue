<script setup lang="ts">
import { computed } from 'vue'
import { visibleWeekRange } from '@/api/challengeStreak'
import BaseTextButton from '@/components/common/BaseTextButton.vue'
import { useRememberedFlag } from '@/composables/useRememberedFlag'
import type { CalendarDay, CalendarWeek } from '@/types/challenge'
import { cn } from '@/utils/cn'

// S-27 기록 현황의 기간 달력(JL13). 월요일 시작 7열. 기록한 날은 색과 함께 "기록" 글자를 보이고, 오늘은 테두리,
// 오늘 이후는 흐리게 보인다. 칸은 누르는 요소가 아니다. 계산은 api/challengeStreak.ts 가 하고 여기서는 그리기만 한다.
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

const shortDate = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`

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
    <table class="w-full table-fixed border-separate border-spacing-0.5 text-center">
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
          <td v-for="(cell, col) in row" :key="col" class="p-0 align-top">
            <div
              v-if="cell"
              :class="
                cn(
                  'flex min-h-10 flex-col items-center justify-center rounded-md border border-line bg-white py-0.5 text-xs text-ink',
                  cell.recorded > 0 && 'border-primary-600 bg-primary-50 text-primary-800',
                  cell.isToday && 'border-2 border-ink',
                  cell.isFuture && 'opacity-50',
                )
              "
            >
              <span aria-hidden="true" class="whitespace-nowrap">{{ shortDate(cell.date) }}</span>
              <span aria-hidden="true" class="min-h-3 font-bold">
                {{ cell.recorded > 0 ? '기록' : '' }}
              </span>
              <span class="sr-only">{{ describe(cell) }}</span>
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
