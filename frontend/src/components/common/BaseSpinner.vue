<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

// tone="inverse" 는 primary·danger 버튼처럼 진한 바탕 위에서 쓴다(Figma 버튼 loading 의 스피너는 흰색).
interface Props {
  size?: 'xs' | 'sm' | 'md' | 'lg'
  tone?: 'default' | 'inverse'
  label?: string
}

const { size = 'md', tone = 'default', label = '불러오는 중' } = defineProps<Props>()

const SIZE_CLASSES = { xs: 'size-3.5', sm: 'size-4', md: 'size-6', lg: 'size-10 border-3' } as const
const TONE_CLASSES = {
  default: 'border-border border-t-primary-600',
  inverse: 'border-text-inverse/40 border-t-text-inverse',
} as const

const classes = computed(() =>
  cn(
    'inline-block animate-spin rounded-full border-2 align-middle',
    TONE_CLASSES[tone],
    SIZE_CLASSES[size],
  ),
)
</script>

<template>
  <span :class="classes" role="status">
    <span class="sr-only">{{ label }}</span>
  </span>
</template>
