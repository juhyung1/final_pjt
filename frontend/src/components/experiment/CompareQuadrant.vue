<script setup lang="ts">
import { QUADRANT_HINTS } from '@/api/analyses'
import BaseChip from '@/components/common/BaseChip.vue'
import type { Quadrant, QuadrantTone } from '@/types/analysis'
import { chipToneOf } from '@/utils/analysisTone'
import { quadrantInfo } from '@/api/compare'

// S-16 "4분면 변화"(Figma: 연한 바탕 카드, 안쪽 여백 24·간격 16): "{직무} 4분면" 뒤에 전 → 후 칩. 칩은 "다음 후보 · 둘 다 높음"처럼 높낮이를 붙이고,
// 근거가 없던 쪽은 "근거 부족" 이다. 자리가 그대로면 그렇다고 알려 준다.
interface Props {
  jobRoleName: string
  before: Quadrant | null
  after: Quadrant | null
  changed: boolean
}

defineProps<Props>()

function chip(value: Quadrant | null): { text: string; tone: QuadrantTone } {
  const info = quadrantInfo(value)
  return {
    // 근거가 없으면 이름 자체가 "근거 부족"이라 뒤에 같은 말을 또 붙이지 않는다.
    text: value ? `${info.label} · ${QUADRANT_HINTS[value]}` : info.label,
    tone: info.tone,
  }
}
</script>

<template>
  <section
    class="flex flex-wrap items-center gap-4 rounded-lg border border-line-card bg-surface-soft p-6"
  >
    <h2 class="m-0 text-body-md font-bold text-ink">{{ jobRoleName }} 4분면</h2>
    <BaseChip :tone="chipToneOf(chip(before).tone)">{{ chip(before).text }}</BaseChip>
    <span class="font-heading text-title-lg text-primary-600" aria-hidden="true">→</span>
    <span class="sr-only">에서</span>
    <BaseChip :tone="chipToneOf(chip(after).tone)">{{ chip(after).text }}</BaseChip>
    <p v-if="!changed" class="m-0 ml-auto text-xs text-ink-muted">4분면 자리는 그대로예요.</p>
  </section>
</template>
