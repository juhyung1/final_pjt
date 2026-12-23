<script setup lang="ts">
import { scoreFixedText } from '@/api/analyses'
import type { ScoreChange, ScoreChangeKind } from '@/types/compare'
import { cn } from '@/utils/cn'

// S-16 표의 점수 한 칸: 전 점수는 작고 흐리게, 후 점수와 변화(+24.5)는 크고 진하게. 그대로면 후 점수만 적는다.
interface Props {
  before: number | null
  after: number | null
  change: ScoreChange
}

defineProps<Props>()

const CHANGE_CLASSES: Record<ScoreChangeKind, string> = {
  up: 'text-primary-600',
  new: 'text-primary-600',
  down: 'text-danger-600',
  lost: 'text-danger-600',
  same: 'text-ink',
  unknown: 'text-ink',
}
const isSame = (kind: ScoreChangeKind) => kind === 'same' || kind === 'unknown'
</script>

<template>
  <span class="inline-flex flex-wrap items-baseline gap-x-2 tabular-nums">
    <span v-if="!isSame(change.kind)" class="text-xs text-ink-muted"
      >{{ scoreFixedText(before) }} →</span
    >
    <strong
      :class="
        cn(after === null ? 'text-sm font-normal text-ink-soft' : 'text-lg font-bold text-ink')
      "
      >{{ scoreFixedText(after) }}</strong
    >
    <strong
      v-if="!isSame(change.kind)"
      :class="cn('text-md font-bold', CHANGE_CLASSES[change.kind])"
      >{{ change.text }}</strong
    >
  </span>
</template>
