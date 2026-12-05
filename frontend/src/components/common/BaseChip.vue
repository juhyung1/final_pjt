<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

interface Props {
  tone?: 'primary' | 'neutral' | 'success'
}

const { tone = 'primary' } = defineProps<Props>()

// Figma 칩: 안쪽 여백 10×4, 모서리 13px, 글자 12px 굵게.
const TONE_CLASSES = {
  primary: 'bg-primary-soft text-primary-ink',
  neutral: 'bg-chip-neutral text-ink-soft',
  success: 'bg-success-soft text-success-ink',
} as const

const classes = computed(() =>
  cn(
    'inline-flex items-center rounded-chip px-2.5 py-1 text-caption font-semibold whitespace-nowrap',
    TONE_CLASSES[tone],
  ),
)
</script>

<template>
  <span :class="classes"><slot /></span>
</template>
