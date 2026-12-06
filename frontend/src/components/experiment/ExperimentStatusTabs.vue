<script setup lang="ts">
import { EXPERIMENT_STATUSES } from '@/api/experiments'
import { cn } from '@/utils/cn'

// 실험 목록의 상태별 보기 탭. 눌린 탭은 aria-pressed 로 알린다. 전체는 값이 빈 문자열이다.
interface Props {
  modelValue: string
}

const { modelValue } = defineProps<Props>()
defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const TABS = [{ value: '', label: '전체' }, ...EXPERIMENT_STATUSES]
</script>

<template>
  <div class="flex flex-wrap gap-2" role="group" aria-label="상태별 보기">
    <button
      v-for="tab in TABS"
      :key="tab.value"
      type="button"
      :class="
        cn(
          'min-h-9 cursor-pointer rounded-full border px-4 py-1 text-sm',
          tab.value === modelValue
            ? 'border-primary-600 bg-primary-50 font-semibold text-primary-600'
            : 'border-line bg-white text-ink-soft hover:bg-surface-soft',
        )
      "
      :aria-pressed="tab.value === modelValue"
      @click="$emit('update:modelValue', tab.value)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>
