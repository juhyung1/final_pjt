<script setup lang="ts" generic="T extends string | number">
import { cn } from '@/utils/cn'
import type { Option } from '@/types/common'

// 선택지가 몇 개 안 되는 전환 탭(게시판·검수 상태 등). 눌린 칸은 aria-pressed 로 알린다.
// preflight 가 없어서 버튼의 기본 테두리·배경을 직접 지운다.
interface Props {
  options: Option<T>[]
  modelValue: T
  label: string // 스크린 리더용 그룹 이름
}

defineProps<Props>()
defineEmits<{ (e: 'select', value: T): void }>()

const BUTTON =
  'min-h-9 cursor-pointer rounded-control border-0 px-4 py-1 text-body-sm whitespace-nowrap'
</script>

<template>
  <div
    class="inline-flex max-w-full self-start overflow-x-auto rounded-row bg-chip-neutral p-0.5"
    role="group"
    :aria-label="label"
  >
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :class="
        cn(
          BUTTON,
          option.value === modelValue
            ? 'bg-white font-semibold text-ink'
            : 'bg-transparent text-ink-soft',
        )
      "
      :aria-pressed="option.value === modelValue"
      @click="$emit('select', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>
