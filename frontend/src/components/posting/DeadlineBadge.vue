<script setup lang="ts">
import { computed } from 'vue'
import { daysLeft } from '@/api/postings'
import BaseChip from '@/components/common/BaseChip.vue'

// 마감 표시 배지: 상시 채용 · D-n · D-day · 마감됨. Figma 칩: 7일 이내(D-7)는 연한 빨강(danger), 그 밖(D-12 …)·상시·마감됨은 중립색이다.
// 색만으로 구분하지 않고 글자도 함께 보여 준다.
interface Props {
  endDate?: string | null
  // 서버가 알려 준 마감 여부. true 면 마감됨, false 면 이 기기 날짜로 지났어도 마감으로 보지 않는다
  // (서버는 서울 날짜, 기기는 자기 날짜라 자정 무렵 하루가 어긋날 수 있다). null 이면 날짜로만 계산한다.
  expired?: boolean | null
}

const URGENT_DAYS = 7

const { endDate = null, expired = null } = defineProps<Props>()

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
  return days <= URGENT_DAYS ? 'danger' : 'neutral'
})
</script>

<template>
  <BaseChip :tone="tone">{{ text }}</BaseChip>
</template>
