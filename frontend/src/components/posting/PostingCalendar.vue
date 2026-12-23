<script setup lang="ts">
import { computed, toRef } from 'vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseMonthCalendar from '@/components/common/BaseMonthCalendar.vue'
import BaseSkeletonList from '@/components/common/BaseSkeletonList.vue'
import LoadError from '@/components/record/LoadError.vue'
import { usePostingCalendar } from '@/features/posting/composables/usePostingCalendar'
import type { CalendarMark } from '@/types/common'
import PostingDayList from './PostingDayList.vue'

// S-19 달력으로 보기: 왼쪽 월간 달력(820) + 오른쪽 선택한 날짜의 마감 공고 카드(360).
// 첫 불러오기 중에도 달력 틀을 바로 그린다. 스피너만 두면 문서가 짧아져 브라우저가 스크롤을 맨 위로 당긴다.
interface Props {
  keyword: string
}

const props = defineProps<Props>()
defineEmits<{ (e: 'show-list'): void }>()

const cal = usePostingCalendar(
  toRef(props, 'keyword'),
  computed(() => true),
)
// 받기 전에는 "0건"으로 보이지 않게 오른쪽 카드 자리에 스피너를 둔다.
const isFirstLoading = computed(() => cal.loading.value && !cal.loaded.value)
const LEGEND: CalendarMark[] = [{ text: '공고 마감', tone: 'danger' }]

// 검색창의 핏루트 표시: 지울 검색어가 없어도 달력을 새로 받는다.
defineExpose({ reload: cal.load })
</script>

<template>
  <LoadError
    v-if="cal.error.value"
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
        :min-month="cal.minMonth"
        :marks="cal.marks.value"
        :legend="LEGEND"
        :loading="cal.loading.value"
        @move="cal.move"
      />
    </div>
    <div class="w-full shrink-0 lg:w-90">
      <BaseSkeletonList v-if="isFirstLoading" :count="1" item-class="h-37.5" />
      <PostingDayList
        v-else
        :date="cal.selected.value"
        :items="cal.selectedItems.value"
        @show-list="$emit('show-list')"
      />
    </div>
  </div>
</template>
