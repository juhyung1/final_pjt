<script setup>
import { computed } from 'vue'
import { daysLeft, deadlineText } from '@/api/postings'

// 마감 표시 배지: 상시 채용 · D-n · D-day · 마감됨. 3일 이내는 눈에 띄는 색, 마감됨은 흐린 색이다.
// 색만으로 구분하지 않고 글자도 함께 보여 준다.
const props = defineProps({
  endDate: { type: String, default: null },
  // 서버가 마감됐다고 알려 주면 날짜와 상관없이 마감됨으로 보인다.
  expired: { type: Boolean, default: false },
})

const text = computed(() => (props.expired ? '마감됨' : deadlineText(props.endDate)))
const tone = computed(() => {
  if (props.expired) return 'expired'
  const left = daysLeft(props.endDate)
  if (left === null) return 'neutral'
  if (left < 0) return 'expired'
  return left <= 3 ? 'soon' : 'primary'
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
