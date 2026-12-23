<script setup lang="ts">
import BaseToggleGroup from './BaseToggleGroup.vue'
import type { Option } from '@/types/common'

// 목록 ↔ 달력 보기 전환. 채용 공고(등록·실시간)와 내 일정이 같은 모양을 쓴다(정렬 토글과 같은 BaseToggleGroup).
interface Props {
  isCalendar: boolean
}
defineProps<Props>()
defineEmits<{ (e: 'change', isCalendar: boolean): void }>()

type View = 'list' | 'calendar'
const VIEWS: Option<View>[] = [
  { value: 'list', label: '목록' },
  { value: 'calendar', label: '달력' },
]
</script>

<template>
  <BaseToggleGroup
    label="보기 방식"
    size="sm"
    :options="VIEWS"
    :model-value="isCalendar ? 'calendar' : 'list'"
    @update:model-value="$emit('change', $event === 'calendar')"
  />
</template>
