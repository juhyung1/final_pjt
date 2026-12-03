<script setup>
import { computed, ref } from 'vue'
import { visibleWeekRange } from '@/api/challengeStreak'

// S-27 기록 현황의 기간 달력(JL13). 월요일 시작 7열. 기록한 날은 색과 함께 "기록" 글자를 보이고, 오늘은 테두리,
// 오늘 이후는 흐리게 보인다. 칸은 누르는 요소가 아니다. 계산은 challengeStreak.js 가 하고 여기서는 그리기만 한다.
const props = defineProps({
  weeks: { type: Array, required: true },
  today: { type: String, required: true },
})

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일']

const expanded = ref(false)
const range = computed(() => visibleWeekRange(props.weeks, props.today))
const shown = computed(() =>
  expanded.value || !range.value.collapsible
    ? props.weeks
    : props.weeks.slice(range.value.from, range.value.to),
)
const hiddenWeeks = computed(() => props.weeks.length - shown.value.length)

const shortDate = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`

function describe(cell) {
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
  <div class="calendar">
    <table class="calendar__table">
      <caption class="sr-only">
        챌린지 기간의 기록한 날 달력
      </caption>
      <thead>
        <tr>
          <th v-for="name in WEEKDAYS" :key="name" scope="col">{{ name }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in shown" :key="index">
          <td v-for="(cell, col) in row" :key="col" class="cell-wrap">
            <div
              v-if="cell"
              class="cell"
              :class="{
                'cell--recorded': cell.recorded > 0,
                'cell--today': cell.isToday,
                'cell--future': cell.isFuture,
              }"
            >
              <span aria-hidden="true" class="cell__date">{{ shortDate(cell.date) }}</span>
              <span aria-hidden="true" class="cell__mark">{{ cell.recorded > 0 ? '기록' : '' }}</span>
              <span class="sr-only">{{ describe(cell) }}</span>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
    <button
      v-if="range.collapsible"
      type="button"
      class="calendar__toggle"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ expanded ? '먼 주 접기' : `전체 기간 펼치기 (${hiddenWeeks}주 더)` }}
    </button>
  </div>
</template>

<style scoped>
.calendar {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
  min-width: 0;
}

.calendar__table {
  width: 100%;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 2px;
  text-align: center;
}

.calendar__table th {
  padding: var(--space-1) 0;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.cell-wrap {
  padding: 0;
  vertical-align: top;
}

.cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 40px;
  padding: 2px 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-tight);
  color: var(--color-text);
}

.cell__date {
  white-space: nowrap;
}

.cell__mark {
  min-height: 1em;
  font-weight: var(--font-weight-bold);
}

.cell--recorded {
  background: var(--color-primary-50);
  border-color: var(--color-primary-500);
  color: var(--color-primary-700);
}

.cell--today {
  border: 2px solid var(--color-text);
}

.cell--future {
  opacity: 0.5;
}

.calendar__toggle {
  padding: 0;
  background: none;
  border: 0;
  color: var(--color-link);
  font: inherit;
  font-size: var(--font-size-sm);
  text-decoration: underline;
  cursor: pointer;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
</style>
