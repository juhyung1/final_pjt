<script setup lang="ts">
import BaseChip from '@/components/common/BaseChip.vue'
import { cn } from '@/utils/cn'

// S-10 위쪽 안내 띠(Figma "오래됨(STALE) 안내"): 칩 + 굵은 한 줄 + 오른쪽 끝 버튼. 안쪽 여백 18×14, 모서리 10, 간격 12.
// warning 은 노란 안내(오래됨), danger 는 연한 빨강(무효·실패).
interface Props {
  tone: 'warning' | 'danger'
  chip?: string
}

const { chip = '' } = defineProps<Props>()

const TONE_CLASSES = {
  warning: 'border-notice-line bg-notice-bg text-warning-600',
  danger: 'border-danger-line bg-danger-50 text-danger-ink',
} as const
</script>

<template>
  <div
    :class="
      cn('flex flex-wrap items-center gap-3 rounded-row border px-4.5 py-3.5', TONE_CLASSES[tone])
    "
  >
    <BaseChip v-if="chip" :tone="tone === 'warning' ? 'alert' : 'danger'">{{ chip }}</BaseChip>
    <p class="min-w-0 text-sm font-semibold"><slot /></p>
    <div v-if="$slots.action" class="ml-auto flex items-center"><slot name="action" /></div>
  </div>
</template>
