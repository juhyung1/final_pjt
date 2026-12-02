<script setup>
import { computed } from 'vue'
import { daysLeft } from '@/api/postings'

// 마감 표시 배지: 상시 채용 · D-n · D-day · 마감됨. 3일 이내는 눈에 띄는 색, 마감됨은 흐린 색이다.
// 색만으로 구분하지 않고 글자도 함께 보여 준다.
const props = defineProps({
  endDate: { type: String, default: null },
  // 서버가 알려 준 마감 여부. true 면 마감됨, false 면 이 기기 날짜로 지났어도 마감으로 보지 않는다
  // (서버는 서울 날짜, 기기는 자기 날짜라 자정 무렵 하루가 어긋날 수 있다). null 이면 날짜로만 계산한다.
  expired: { type: Boolean, default: null },
})

// 서버가 아직 마감 전이라고 하면 지난 날짜도 오늘(0일 남음)로 본다.
const left = computed(() => {
  const value = daysLeft(props.endDate)
  return props.expired === false && value !== null && value < 0 ? 0 : value
})

const text = computed(() => {
  if (props.expired === true) return '마감됨'
  if (left.value === null) return '상시 채용'
  if (left.value < 0) return '마감됨'
  return left.value === 0 ? 'D-day' : `D-${left.value}`
})
const tone = computed(() => {
  if (props.expired === true) return 'expired'
  const days = left.value
  if (days === null) return 'neutral'
  if (days < 0) return 'expired'
  return days <= 3 ? 'soon' : 'primary'
})
</script>

<template>
  <span class="badge" :class="`badge--${tone}`">{{ text }}</span>
</template>

<style scoped>
.badge {
  display: inline-block;
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-base);
  white-space: nowrap;
}

.badge--primary {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.badge--soon {
  background: var(--color-warning-50);
  color: var(--color-warning-600);
}

.badge--neutral,
.badge--expired {
  background: var(--color-neutral-100);
  color: var(--color-neutral-700);
}
</style>
