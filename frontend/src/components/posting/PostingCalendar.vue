<script setup lang="ts">
import { computed, toRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseMonthCalendar from '@/components/common/BaseMonthCalendar.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import { usePostingCalendar } from '@/features/posting/composables/usePostingCalendar'
import type { CalendarMark } from '@/types/common'
import PostingDayList from './PostingDayList.vue'

// S-19 달력으로 보기: 왼쪽 월간 달력(820) + 오른쪽 선택한 날짜의 마감 공고 카드(360).
interface Props {
  keyword: string
}

const props = defineProps<Props>()
defineEmits<{ (e: 'show-list'): void }>()

const cal = usePostingCalendar(
  toRef(props, 'keyword'),
  computed(() => true),
)
const LEGEND: CalendarMark[] = [{ text: '공고 마감', tone: 'danger' }]
</script>

<template>
  <div v-if="cal.loading.value && !cal.loaded.value" class="flex justify-center p-6">
    <BaseSpinner size="lg" />
  </div>
  <LoadError
    v-else-if="cal.error.value"
    :message="cal.error.value.message"
    :request-id="cal.error.value.requestId"
  >
    <BaseButton variant="secondary" @click="cal.load">다시 시도</BaseButton>
  </LoadError>
  <div v-else class="flex flex-col gap-5 lg:flex-row">
    <div class="min-w-0 flex-1">
      <BaseMonthCalendar
        v-model:selected="cal.selected.value"
        :month="cal.month.value"
        :marks="cal.marks.value"
        :legend="LEGEND"
        :loading="cal.loading.value"
        @move="cal.move"
      />
    </div>
    <div class="w-full shrink-0 lg:w-90">
      <PostingDayList
        :date="cal.selected.value"
        :items="cal.selectedItems.value"
        @show-list="$emit('show-list')"
      />
    </div>
  </div>
</template>
