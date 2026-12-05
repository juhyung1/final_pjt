<script setup lang="ts">
import { cn } from '@/utils/cn'

// S-10 위쪽 안내 띠. warning 은 노란 안내, danger 는 빨간 글자(연한 빨간 배경 토큰이 아직 없어 테두리로 구분).
interface Props {
  tone: 'warning' | 'danger'
}

defineProps<Props>()

const TONE_CLASSES = {
  warning: 'border-notice-line bg-notice-soft text-notice-ink',
  danger: 'border-danger-line bg-white text-danger-ink',
} as const
</script>

<template>
  <p
    :class="
      cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-row border px-4 py-3 text-body-sm',
        TONE_CLASSES[tone],
      )
    "
  >
    <slot />
  </p>
</template>
