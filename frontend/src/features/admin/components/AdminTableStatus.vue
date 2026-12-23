<script setup lang="ts">
import { cn } from '@/utils/cn'
import type { AdminStatusTone } from '../adminTable'

// 운영 표의 상태: 얇은 테두리 안에 점과 글자(12/23 사용자 결정). 다른 화면은 BaseStatus 를 쓴다.
// 뜻은 글자가 전하므로 점은 장식이다.
interface Props {
  tone: AdminStatusTone
}

const { tone } = defineProps<Props>()

const DOT_CLASSES: Record<AdminStatusTone, string> = {
  idle: 'bg-ink-muted',
  active: 'bg-primary-600',
  waiting: 'bg-warning-600',
  done: 'bg-success-600',
  failed: 'bg-danger-600',
}
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 font-component text-xs font-semibold whitespace-nowrap text-ink"
  >
    <span
      :class="cn('size-1.5 shrink-0 rounded-full', DOT_CLASSES[tone])"
      :data-tone="tone"
      aria-hidden="true"
    />
    <slot />
  </span>
</template>
