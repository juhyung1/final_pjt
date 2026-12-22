<script setup lang="ts">
import BaseToggleGroup from './BaseToggleGroup.vue'
import type { Option } from '@/types/common'

// 목록 ↔ 달력 보기 전환. 공고 검색(등록·실시간)과 내 일정이 같은 모양을 쓴다(정렬 토글과 같은 BaseToggleGroup).
interface Props {
  isCalendar: boolean
}
defineProps<Props>()
defineEmits<{ (e: 'change', isCalendar: boolean): void }>()

type View = 'list' | 'calendar'
const VIEWS: Option<View>[] = [
  { value: 'list', label: '목록으로 보기', icon: 'menu' },
  { value: 'calendar', label: '달력으로 보기', icon: 'calendar' },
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
