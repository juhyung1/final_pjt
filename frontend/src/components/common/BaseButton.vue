<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { cn } from '@/utils/cn'
import BaseSpinner from './BaseSpinner.vue'

// Figma "버튼 / BaseButton" 컴포넌트 세트: variant(primary·secondary·ghost·danger) × size(sm·md·lg) × state(default·hover·disabled·loading).
// 최종 화면 프레임에는 이 세트와 다른, 손으로 그린 버튼이 더 많다(모서리 9·안쪽 여백 18×11·글자 NanumSquare 14 굵게).
// 그 모양은 size="frame"(큰 버튼)·"frame-lg"(15px 큰 버튼)·"frame-sm"(카드 안 작은 버튼)과 variant="outline"(흰 바탕 + line-card 테두리 + 파란 글자)·
// "outline-danger"(삭제)로 만든다. 값은 인벤토리 4절 "값이 서로 다른 곳".
// to 를 주면 <a>(RouterLink)로 그려 링크 안에 버튼을 넣는 일(잘못된 HTML)을 피한다.
interface Props {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline' | 'outline-danger' | 'plain'
  size?: 'sm' | 'md' | 'lg' | 'frame' | 'frame-sm' | 'frame-lg'
  type?: 'button' | 'submit' | 'reset'
  to?: RouteLocationRaw
  loading?: boolean
  disabled?: boolean
  block?: boolean
}

const {
  variant = 'primary',
  size = 'md',
  type = 'button',
  to = undefined,
  loading = false,
  disabled = false,
  block = false,
} = defineProps<Props>()

// 호버: primary 는 primary-700, danger 는 danger-700, secondary 는 neutral-100, ghost 는 primary-50 (Figma state=hover)
const VARIANT_CLASSES = {
  primary: 'bg-primary-600 text-text-inverse hover:bg-primary-700',
  secondary: 'border border-border-strong bg-surface text-text hover:bg-neutral-100',
  ghost: 'bg-transparent text-primary-600 hover:bg-primary-50',
  danger: 'bg-danger-600 text-text-inverse hover:bg-danger-700',
  outline: 'border border-line-card bg-surface text-primary-600 hover:bg-primary-50',
  // 테두리·바탕 없는 검은 글자 버튼(실험 목록의 "실험 상세"·"회고 보기")
  plain: 'bg-transparent text-ink hover:bg-surface-soft',
  'outline-danger': 'border border-danger-line bg-surface text-danger-ink hover:bg-danger-50',
} as const

// sm 높이 32·안쪽 여백 12×4·글자 14, md 높이 40·16×8·16, lg 높이 48·24×12·18
const SIZE_CLASSES = {
  sm: 'min-h-8 px-3 py-1 text-sm',
  md: 'min-h-control px-4 py-2 text-md',
  lg: 'min-h-12 px-6 py-3 text-lg',
  frame: 'rounded-control px-4.5 py-2.75 font-body text-sm leading-normal font-semibold',
  'frame-sm': 'rounded-control px-3 py-2 font-body text-label leading-normal font-semibold',
  // 실험 목록(S-13)처럼 글자 15px·위아래 12 로 그린 큰 버튼
  'frame-lg': 'rounded-control px-4.5 py-3 font-body text-body-md leading-normal font-semibold',
} as const

const isDisabled = computed(() => disabled || loading)

const classes = computed(() =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-md font-component leading-none font-medium whitespace-nowrap no-underline',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    isDisabled.value && 'pointer-events-none opacity-50',
    block && 'flex w-full',
  ),
)
</script>

<template>
  <RouterLink
    v-if="to !== undefined"
    :to="to"
    :class="classes"
    :aria-disabled="isDisabled || undefined"
  >
    <slot />
  </RouterLink>
  <button
    v-else
    :class="classes"
    :type="type"
    :disabled="isDisabled"
    :aria-busy="loading || undefined"
  >
    <BaseSpinner
      v-if="loading"
      :size="size === 'sm' || size === 'frame-sm' ? 'xs' : 'sm'"
      tone="inverse"
      label="처리 중"
    />
    <slot />
  </button>
</template>
