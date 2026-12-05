<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { QuadrantLabel } from '@/types/compare'
import { chipToneOf } from '@/utils/analysisTone'

// S-16 "4분면 변화": 전 → 후 4분면 이름. 자리가 그대로면 그렇다고 알려 준다.
interface Props {
  before: QuadrantLabel
  after: QuadrantLabel
  changed: boolean
}

defineProps<Props>()
</script>

<template>
  <BaseCard title="4분면 변화">
    <p class="flex flex-wrap items-center gap-3">
      <BaseChip :tone="chipToneOf(before.tone)">{{ before.label }}</BaseChip>
      <span aria-hidden="true">→</span>
      <span class="sr-only">에서</span>
      <BaseChip :tone="chipToneOf(after.tone)">{{ after.label }}</BaseChip>
    </p>
    <p v-if="!changed" class="text-body-sm text-ink-muted">4분면 자리는 그대로예요.</p>
  </BaseCard>
</template>
