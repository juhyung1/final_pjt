<script setup lang="ts">
import { computed, ref } from 'vue'
import { EXPERIMENT_STATUSES } from '@/api/experiments'
import { useTabIndicator } from '@/composables/useTabIndicator'
import type { Option } from '@/types/common'
import { cn } from '@/utils/cn'

// S-13 실험 상태 필터(목업 v2 밑줄 탭): 글자만 놓고 아래에 옅은 선을 긋는다. "전체 4"·"계획 1" 처럼 건수를 붙인다.
// 실험실의 다른 탭(챌린지 기간 필터)도 options·label 만 바꿔 같은 모양으로 쓴다.
// 고른 칸은 파란 글자와 파란 밑줄이고, 밑줄은 막대 하나(useTabIndicator)가 칸 사이를 미끄러진다. 눌린 칸은 aria-pressed 로 알린다. 전체는 값이 빈 문자열이다.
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

const root = ref<HTMLElement | null>(null)
const { style: indicatorStyle, isAnimated } = useTabIndicator(root, () => modelValue)

const textOf = (tab: { value: string; label: string }) => {
  const count = counts[tab.value]
  return count === null || count === undefined ? tab.label : `${tab.label} ${count}`
}
</script>

<template>
  <div
    ref="root"
    class="relative flex overflow-x-auto border-b border-line"
    role="group"
    :aria-label="label"
  >
    <span
      aria-hidden="true"
      :class="
        cn(
          'pointer-events-none absolute top-0 left-0 border-b-2 border-primary-600',
          isAnimated && 'transition-indicator',
        )
      "
      :style="indicatorStyle"
    />
    <button
      v-for="tab in tabs"
      :key="tab.value"
      type="button"
      :class="
        cn(
          'cursor-pointer border-0 bg-transparent px-5 py-3 max-md:px-3.5 transition-colors duration-fast ease-out-soft font-component text-body-md leading-normal font-medium whitespace-nowrap',
          tab.value === modelValue ? 'text-primary-600' : 'text-ink-soft hover:text-ink',
        )
      "
      :aria-pressed="tab.value === modelValue"
      :data-tab-active="tab.value === modelValue"
      @click="$emit('update:modelValue', tab.value)"
    >
      {{ textOf(tab) }}
    </button>
  </div>
</template>
