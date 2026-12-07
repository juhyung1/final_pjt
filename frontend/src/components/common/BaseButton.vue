<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { cn } from '@/utils/cn'
import BaseSpinner from './BaseSpinner.vue'

// Figma "버튼 / BaseButton" 컴포넌트 세트: variant(primary·secondary·ghost·danger) × size(sm·md·lg) × state(default·hover·disabled·loading).
// 최종 화면 프레임에는 이 세트와 값이 다른 손으로 그린 버튼(모서리 9·여백 18×11)도 있었지만, 값이 어긋나면 컴포넌트 세트를 따른다는
// 결정에 따라 세트 값 하나로 통일했다(docs/inji0212/changes/2026-12-06-Figma-결정-반영-임시-UI.md 1절).
// to 를 주면 <a>(RouterLink)로 그려 링크 안에 버튼을 넣는 일(잘못된 HTML)을 피한다.
interface Props {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'plain'
  size?: 'sm' | 'md' | 'lg'
  type?: 'button' | 'submit' | 'reset'
  to?: RouteLocationRaw
  href?: string // 밖으로 나가는 주소: <a> 를 새 탭으로 연다(noopener)
  loading?: boolean
  disabled?: boolean
  block?: boolean
}

const {
  variant = 'primary',
  size = 'md',
  type = 'button',
  to = undefined,
  href = undefined,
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
  // 테두리·바탕 없는 검은 글자 버튼(실험 목록의 "실험 상세"·"회고 보기")
  plain: 'bg-transparent text-ink hover:bg-surface-soft',
} as const

// sm 높이 32·안쪽 여백 12×4·글자 14, md 높이 40·16×8·16, lg 높이 48·24×12·18
const SIZE_CLASSES = {
  sm: 'min-h-8 px-3 py-1 text-sm',
  md: 'min-h-control px-4 py-2 text-md',
  lg: 'min-h-12 px-6 py-3 text-lg',
} as const

const isDisabled = computed(() => disabled || loading)

const classes = computed(() =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-md font-component leading-none font-medium whitespace-nowrap no-underline transition duration-fast ease-out-soft active:scale-98',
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
  <a
    v-else-if="href !== undefined"
    :href="href"
    :class="classes"
    target="_blank"
    rel="noopener noreferrer"
  >
    <slot />
    <span class="sr-only"> (새 탭에서 열려요)</span>
  </a>
  <button
    v-else
    :class="classes"
    :type="type"
    :disabled="isDisabled"
    :aria-busy="loading || undefined"
  >
    <BaseSpinner
      v-if="loading"
      :size="size === 'sm' ? 'xs' : 'sm'"
      tone="inverse"
      label="처리 중"
    />
    <slot />
  </button>
</template>
