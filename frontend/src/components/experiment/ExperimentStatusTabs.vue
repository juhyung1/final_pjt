<script setup lang="ts">
import { computed } from 'vue'
import { EXPERIMENT_STATUSES } from '@/api/experiments'
import type { Option } from '@/types/common'
import { cn } from '@/utils/cn'

// S-13 실험 상태 필터(Figma "실험 상태 필터"): 안쪽 여백 12·모서리 8 상자에 "전체 4"·"계획 1" 처럼 건수를 붙인다.
// 실험실의 다른 탭(챌린지 기간 필터)도 options·label 만 바꿔 같은 모양으로 쓴다.
// 고른 칸은 primary-600 바탕 흰 글자, 나머지는 primary-50 바탕 파란 글자(15px 굵게). 눌린 칸은 aria-pressed 로 알린다. 전체는 값이 빈 문자열이다.
interface Props {
  modelValue: string
  /** 상태별 건수. 모르는 값은 null(건수를 붙이지 않는다) */
  counts?: Record<string, number | null>
  /** 고를 칸. 안 주면 실험 상태 */
  options?: Option<string>[]
  /** 낭독기용 묶음 이름 */
  label?: string
}

const { modelValue, counts = {}, options, label = '상태별 보기' } = defineProps<Props>()
defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const tabs = computed(() => options ?? [{ value: '', label: '전체' }, ...EXPERIMENT_STATUSES])

const textOf = (tab: { value: string; label: string }) => {
  const count = counts[tab.value]
  return count === null || count === undefined ? tab.label : `${tab.label} ${count}`
}
</script>

<template>
  <div class="flex flex-wrap gap-3" role="group" :aria-label="label">
    <button
      v-for="tab in tabs"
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
