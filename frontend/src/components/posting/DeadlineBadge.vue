<script setup lang="ts">
import { computed } from 'vue'
import { daysLeft } from '@/api/postings'
import BaseChip from '@/components/common/BaseChip.vue'
import { cn } from '@/utils/cn'
import { deadlineTone } from '@/utils/deadlineTone'

// 마감 표시 배지: 상시 채용 · D-n · D-day · 마감됨. 당일·하루 전은 빨강, 5일 전부터 파랑, 그 밖·상시·마감됨은 중립색이다(deadlineTone).
// 색만으로 구분하지 않고 글자도 함께 보여 준다.
interface Props {
  endDate?: string | null
  // 서버가 알려 준 마감 여부. true 면 마감됨, false 면 이 기기 날짜로 지났어도 마감으로 보지 않는다
  // (서버는 서울 날짜, 기기는 자기 날짜라 자정 무렵 하루가 어긋날 수 있다). null 이면 날짜로만 계산한다.
  expired?: boolean | null
  /** 칩 바탕 없이 색 글자만(줄 목록) */
  plain?: boolean
}

const { endDate = null, expired = null, plain = false } = defineProps<Props>()

const PLAIN_CLASSES = {
  danger: 'text-danger-600',
  primary: 'text-primary-700',
  neutral: 'text-ink-soft',
} as const

// 서버가 아직 마감 전이라고 하면 지난 날짜도 오늘(0일 남음)로 본다.
const left = computed(() => {
  const value = daysLeft(endDate)
  return expired === false && value !== null && value < 0 ? 0 : value
})

const text = computed(() => {
  if (expired === true) return '마감됨'
  if (left.value === null) return '상시 채용'
  if (left.value < 0) return '마감됨'
  return left.value === 0 ? 'D-day' : `D-${left.value}`
})

const tone = computed(() => {
  if (expired === true) return 'neutral'
  const days = left.value
  if (days === null || days < 0) return 'neutral'
  return deadlineTone(days)
})
</script>

<template>
  <span v-if="plain" :class="cn('text-xs font-semibold whitespace-nowrap', PLAIN_CLASSES[tone])">{{
    text
  }}</span>
  <BaseChip v-else :tone="tone">{{ text }}</BaseChip>
</template>
