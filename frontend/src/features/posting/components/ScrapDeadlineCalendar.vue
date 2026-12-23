<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { todayText } from '@/api/postings'
import { monthOf, shiftMonth } from '@/api/schedules'
import BaseMonthCalendar from '@/components/common/BaseMonthCalendar.vue'
import { savedPostingKey, savedPostingRoute } from '@/features/posting/savedPosting'
import type { CalendarMark } from '@/types/common'
import type { Scrap } from '@/types/posting'
import { dayTitle } from '@/utils/calendar'

// S-21 저장한 공고의 마감일만 보이는 작은 달력(목업 v2). 날짜를 누르면 그날 마감하는 공고가 아래에 나온다.
// 공고 달력과 같이 이번 달보다 앞으로는 가지 않는다(12/23).
interface Props {
  byDate: Record<string, Scrap[]>
}

const { byDate } = defineProps<Props>()

const today = todayText()
const thisMonth = monthOf(today)
const month = ref(thisMonth)
const selected = ref(today)
watch(month, (value) => {
  selected.value = today.startsWith(value) ? today : ''
})
const marks = computed<Record<string, CalendarMark[]>>(() =>
  Object.fromEntries(
    Object.entries(byDate).map(([date, items]) => [
      date,
      [{ text: `마감 ${items.length}건`, tone: date < today ? 'primary' : 'danger' }],
    ]),
  ),
)
const dayItems = computed(() => byDate[selected.value] ?? [])
</script>

<template>
  <section class="flex flex-col gap-3" aria-label="저장한 공고 마감 달력">
    <BaseMonthCalendar
      v-model:selected="selected"
      compact
      :month="month"
      :min-month="thisMonth"
      :marks="marks"
      @move="month = shiftMonth(month, $event) ?? month"
    />
    <div v-if="selected" class="flex flex-col gap-1.5 px-1 text-sm" aria-live="polite">
      <p class="text-xs text-ink-muted">{{ dayTitle(selected) }} 마감</p>
      <p v-if="!dayItems.length" class="text-ink-soft">마감하는 공고가 없어요.</p>
      <ul v-else class="flex flex-col gap-1.5">
        <li v-for="item in dayItems" :key="savedPostingKey(item)">
          <RouterLink
            class="text-ink no-underline hover:text-primary-600"
            :to="savedPostingRoute(item)"
            >{{ [item.company, item.title].filter(Boolean).join(' · ') }}</RouterLink
          >
        </li>
      </ul>
    </div>
    <RouterLink class="px-1 text-xs font-semibold text-primary-600" to="/schedules"
      >지원 관리에서 모든 일정 보기</RouterLink
    >
  </section>
</template>
