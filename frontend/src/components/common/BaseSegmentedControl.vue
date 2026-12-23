<script setup lang="ts" generic="T extends string | number">
import { ref } from 'vue'
import BaseNumberRoll from './BaseNumberRoll.vue'
import { useTabIndicator } from '@/composables/useTabIndicator'
import { cn } from '@/utils/cn'
import type { Option } from '@/types/common'

// 선택지가 몇 개 안 되는 전환 탭(게시판·검수 상태 등). Figma "탭 / 상태 필터": 알약 모양, 안쪽 여백 12×8, 글자 14px 굵게(S-Core Dream),
// 눌린 탭은 primary-600 배경·흰 글자, 안 눌린 탭은 흰 배경·테두리. option.count 가 있으면 라벨 뒤에 건수가 붙는다.
// 눌린 칸은 aria-pressed 로 알린다. 눌린 칸의 바탕은 칸마다 칠하지 않고 막대 하나(useTabIndicator)가 칸 사이를 미끄러진다.
interface Props {
  options: Option<T>[]
  modelValue: T
  label: string // 스크린 리더용 그룹 이름
  tone?: 'primary' | 'dark' // dark: 2단 상태 필터(A-02 대기·승인·제외), 눌린 칸이 ink 바탕
}
const { tone = 'primary', modelValue } = defineProps<Props>()

defineEmits<{ (e: 'select', value: T): void }>()

const TAB =
  'inline-flex items-center rounded-full border px-3 py-2 font-component text-chip whitespace-nowrap transition-colors duration-base ease-out-soft'

const root = ref<HTMLElement | null>(null)
const { style: indicatorStyle, isAnimated } = useTabIndicator(root, () => modelValue)
const isActive = (value: T) => value === modelValue
</script>

<template>
  <div
    ref="root"
    class="relative flex max-w-full gap-2 self-start overflow-x-auto"
    role="group"
    :aria-label="label"
  >
    <span
      aria-hidden="true"
      :class="
        cn(
          'pointer-events-none absolute top-0 left-0 rounded-full',
          tone === 'dark' ? 'bg-ink' : 'bg-primary-600',
          isAnimated && 'transition-indicator',
        )
      "
      :style="indicatorStyle"
    />
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :class="
        cn(
          TAB,
          isActive(option.value)
            ? tone === 'dark'
              ? 'border-ink bg-surface text-text-inverse'
              : 'border-primary-600 bg-surface text-text-inverse'
            : 'border-border bg-surface text-text hover:bg-neutral-100',
        )
      "
      :aria-pressed="isActive(option.value)"
      :data-tab-active="isActive(option.value)"
      @click="$emit('select', option.value)"
    >
      <span class="relative z-10 inline-flex items-center gap-1">
        <span class="font-semibold">{{ option.label }}</span>
        <span
          v-if="option.count !== undefined"
          :class="isActive(option.value) ? '' : 'text-text-muted'"
        >
          <BaseNumberRoll :value="option.count" />
        </span>
      </span>
    </button>
  </div>
</template>
