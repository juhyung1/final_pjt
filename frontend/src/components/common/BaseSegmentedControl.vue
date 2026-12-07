<script setup lang="ts" generic="T extends string | number">
import { cn } from '@/utils/cn'
import type { Option } from '@/types/common'

// 선택지가 몇 개 안 되는 전환 탭(게시판·검수 상태 등). Figma "탭 / 상태 필터": 알약 모양, 안쪽 여백 12×8, 글자 14px 굵게(S-Core Dream),
// 눌린 탭은 primary-600 배경·흰 글자, 안 눌린 탭은 흰 배경·테두리. option.count 가 있으면 라벨 뒤에 건수가 붙는다.
// 눌린 칸은 aria-pressed 로 알린다.
interface Props {
  options: Option<T>[]
  modelValue: T
  label: string // 스크린 리더용 그룹 이름
  tone?: 'primary' | 'dark' // dark: 2단 상태 필터(A-02 대기·승인·제외), 눌린 칸이 ink 바탕
}
const { tone = 'primary' } = defineProps<Props>()

defineEmits<{ (e: 'select', value: T): void }>()

const TAB =
  'inline-flex items-center gap-1 rounded-full border px-3 py-2 font-component text-sm whitespace-nowrap transition-colors duration-fast ease-out-soft'
</script>

<template>
  <div class="flex max-w-full gap-2 self-start overflow-x-auto" role="group" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :class="
        cn(
          TAB,
          option.value === modelValue
            ? tone === 'dark'
              ? 'border-ink bg-ink text-text-inverse'
              : 'border-primary-600 bg-primary-600 text-text-inverse'
            : 'border-border bg-surface text-text hover:bg-neutral-100',
        )
      "
      :aria-pressed="option.value === modelValue"
      @click="$emit('select', option.value)"
    >
      <span class="font-semibold">{{ option.label }}</span>
      <span
        v-if="option.count !== undefined"
        :class="option.value === modelValue ? '' : 'text-text-muted'"
      >
        {{ option.count }}
      </span>
    </button>
  </div>
</template>
