<script setup lang="ts">
import { computed } from 'vue'
import { monthTitle, monthWeeks } from '@/utils/calendar'
import { cn } from '@/utils/cn'
import { dayKeyTarget, isOutOfRange } from '@/utils/dateInput'

// 날짜 선택 창의 한 달 격자(월요일 시작). Tab 은 cursor 칸 하나만 받고, 칸 사이는 방향키·Home·End·PageUp/Down(Shift 는 1년)이다.
interface Props {
  month: string // 'YYYY-MM'
  cursor: string
  value: string
  today: string
  min: string
  max: string
}

const { month, cursor, value, today, min, max } = defineProps<Props>()
const emit = defineEmits<{ (e: 'move', date: string): void; (e: 'pick', date: string): void }>()

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']
const weeks = computed(() => monthWeeks(month))

function onKeydown(event: KeyboardEvent) {
  const target = dayKeyTarget(cursor, event.key, event.shiftKey)
  if (!target) return
  event.preventDefault()
  emit('move', target)
}
</script>

<template>
  <div
    class="flex flex-col gap-0.5"
    role="grid"
    :aria-label="monthTitle(month)"
    @keydown="onKeydown"
  >
    <div class="grid grid-cols-7" role="row">
      <span
        v-for="day in WEEKDAYS"
        :key="day"
        class="text-center text-xs leading-4 font-semibold text-text-muted"
        role="columnheader"
      >
        {{ day }}
      </span>
    </div>
    <div v-for="(week, w) in weeks" :key="w" class="grid grid-cols-7 gap-0.5" role="row">
      <template v-for="(date, d) in week" :key="d">
        <span v-if="!date" class="h-10" role="gridcell" />
        <button
          v-else
          type="button"
          role="gridcell"
          :class="
            cn(
              'h-10 min-w-0 rounded-md text-sm disabled:cursor-default disabled:text-neutral-300',
              date === today && 'font-bold text-primary-600 ring-1 ring-primary-300 ring-inset',
              date === value
                ? 'bg-primary-600 font-bold text-text-inverse'
                : 'enabled:hover:bg-primary-50',
            )
          "
          :data-date="date"
          :data-cursor="date === cursor ? '' : undefined"
          :tabindex="date === cursor ? 0 : -1"
          :disabled="isOutOfRange(date, min, max)"
          :aria-selected="date === value"
          :aria-current="date === today ? 'date' : undefined"
          :aria-label="`${monthTitle(month)} ${Number(date.slice(8))}일 ${WEEKDAYS[d]}요일`"
          @click="$emit('pick', date)"
        >
          {{ Number(date.slice(8)) }}
        </button>
      </template>
    </div>
  </div>
</template>
