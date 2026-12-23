<script setup lang="ts">
import { toRef } from 'vue'
import BaseMonthCalendar from '@/components/common/BaseMonthCalendar.vue'
import { useLivePostingCalendar } from '@/features/posting/composables/useLivePostingCalendar'
import type { CalendarMark } from '@/types/common'
import type { LivePosting } from '@/types/posting'
import PostingDayList from './PostingDayList.vue'

// S-19 실시간 공공기관 탭의 달력으로 보기. 등록 공고 달력(PostingCalendar)과 같은 틀이다.
interface Props {
  items: LivePosting[]
  loading: boolean
}

const props = defineProps<Props>()
defineEmits<{ (e: 'show-list'): void }>()

const cal = useLivePostingCalendar(toRef(props, 'items'))
const LEGEND: CalendarMark[] = [{ text: '공고 마감', tone: 'danger' }]
</script>

<template>
  <div class="flex flex-col gap-5 lg:flex-row">
    <div class="min-w-0 flex-1">
      <BaseMonthCalendar
        v-model:selected="cal.selected.value"
        :month="cal.month.value"
        :min-month="cal.minMonth"
        :marks="cal.marks.value"
        :legend="LEGEND"
        :loading="loading"
        @move="cal.move"
      />
    </div>
    <div class="w-full shrink-0 lg:w-90">
      <PostingDayList
        :date="cal.selected.value"
        :items="cal.selectedItems.value"
        route-name="LivePostingDetail"
        @show-list="$emit('show-list')"
      />
    </div>
  </div>
</template>
