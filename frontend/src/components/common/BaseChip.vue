<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/utils/cn'

interface Props {
  tone?: 'primary' | 'neutral' | 'success' | 'notice' | 'danger'
}

const { tone = 'primary' } = defineProps<Props>()

// Figma 칩: 안쪽 여백 10×4, 모서리 13px, 글자 12px 굵게.
const TONE_CLASSES = {
  primary: 'bg-primary-soft text-primary-ink',
  neutral: 'bg-chip-neutral text-ink-soft',
  success: 'bg-success-soft text-success-ink',
  notice: 'bg-notice-soft text-notice-ink',
  // 연한 빨간 배경 토큰이 아직 없어 흰 배경에 테두리로 구분한다(확인 필요: danger-soft 토큰).
  danger: 'border border-danger-line bg-white text-danger-ink',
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
