<script setup lang="ts" generic="T extends string | number">
import { cn } from '@/utils/cn'
import type { Option } from '@/types/common'

// Figma "보기 전환": 테두리 line 1px·모서리 9 상자 안에 칸이 붙어 있고, 고른 칸은 primary-600 바탕에 흰 글자(14px 굵게).
// 칸 하나는 안쪽 여백 20×9(size="sm" 은 12×7, 정렬 토글). 눌림 상태는 aria-pressed 로 알린다.
interface Props {
  options: Option<T>[]
  label: string // 스크린 리더용 그룹 이름
  size?: 'md' | 'sm'
}

const { size = 'md' } = defineProps<Props>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <div
    class="inline-flex self-start overflow-hidden rounded-md border border-line"
    role="group"
    :aria-label="label"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :disabled="option.disabled"
      :class="
        cn(
          'cursor-pointer border-0 bg-surface transition-colors duration-fast ease-out-soft font-body text-sm leading-normal font-semibold text-ink-soft disabled:cursor-default disabled:opacity-50',
          size === 'sm' ? 'px-3 py-1.75' : 'px-5 py-2.25',
          model === option.value && 'bg-primary-600 text-white',
        )
      "
      :aria-pressed="model === option.value"
      @click="model = option.value"
    >
      {{ option.label }}
    </button>
  </div>
</template>
