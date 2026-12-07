<script setup lang="ts">
import { EXPERIMENT_STATUSES } from '@/api/experiments'
import { cn } from '@/utils/cn'

// S-13 실험 상태 필터(Figma "실험 상태 필터"): 안쪽 여백 12·모서리 8 상자에 "전체 4"·"계획 1" 처럼 건수를 붙인다.
// 고른 칸은 primary-600 바탕 흰 글자, 나머지는 primary-50 바탕 파란 글자(15px 굵게). 눌린 칸은 aria-pressed 로 알린다. 전체는 값이 빈 문자열이다.
interface Props {
  modelValue: string
  /** 상태별 건수. 모르는 값은 null(건수를 붙이지 않는다) */
  counts?: Record<string, number | null>
}

const { modelValue, counts = {} } = defineProps<Props>()
defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const TABS = [{ value: '', label: '전체' }, ...EXPERIMENT_STATUSES]

const textOf = (tab: { value: string; label: string }) => {
  const count = counts[tab.value]
  return count === null || count === undefined ? tab.label : `${tab.label} ${count}`
}
</script>

<template>
  <div class="flex flex-wrap gap-3" role="group" aria-label="상태별 보기">
    <button
      v-for="tab in TABS"
      :key="tab.value"
      type="button"
      :class="
        cn(
          'cursor-pointer rounded-md border-0 p-3 transition-colors duration-fast ease-out-soft font-body text-body-md leading-normal font-bold',
          tab.value === modelValue
            ? 'bg-primary-600 text-white'
            : 'bg-primary-50 text-primary-800 hover:bg-primary-100',
        )
      "
      :aria-pressed="tab.value === modelValue"
      @click="$emit('update:modelValue', tab.value)"
    >
      {{ textOf(tab) }}
    </button>
  </div>
</template>
