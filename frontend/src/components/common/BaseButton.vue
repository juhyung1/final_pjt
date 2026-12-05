<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'
import BaseSpinner from './BaseSpinner.vue'

interface Props {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
  type?: 'button' | 'submit' | 'reset'
  loading?: boolean
  disabled?: boolean
  block?: boolean
}

const {
  variant = 'primary',
  size = 'md',
  type = 'button',
  loading = false,
  disabled = false,
  block = false,
} = defineProps<Props>()

// Figma 버튼: 기본은 18×11 안쪽 여백, 모서리 9px, 글자 14px 굵게. sm 은 12×8, 글자 13px.
const VARIANT_CLASSES = {
  primary: 'border-primary bg-primary text-white',
  secondary: 'border-line-card bg-white text-primary',
  ghost: 'border-transparent bg-transparent text-primary',
  danger: 'border-danger-line bg-white text-danger-ink',
} as const

const SIZE_CLASSES = {
  md: 'px-4.5 py-2.75 text-body-sm',
  sm: 'px-3 py-2 text-label',
} as const

const classes = computed(() =>
  cn(
    'inline-flex items-center justify-center gap-2 rounded-control border font-semibold whitespace-nowrap',
    'enabled:hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    block && 'flex w-full',
  ),
)
</script>

<template>
  <button
    :class="classes"
    :type="type"
    :disabled="disabled || loading"
    :aria-busy="loading || undefined"
  >
    <BaseSpinner v-if="loading" size="sm" label="처리 중" />
    <slot />
  </button>
</template>
