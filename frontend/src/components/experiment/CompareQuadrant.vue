<script setup lang="ts">
import { QUADRANT_HINTS } from '@/api/analyses'
import { quadrantInfo } from '@/api/compare'
import type { Quadrant, QuadrantTone } from '@/types/analysis'
import { cn } from '@/utils/cn'

// S-16 "4분면 변화" 한 줄: "{직무} 4분면" 뒤에 전 → 후를 색 글자로. 이름 뒤에 "둘 다 높음"처럼 높낮이를 붙이고,
// 근거가 없던 쪽은 "근거 부족"이다. 자리가 그대로면 한 번만 적고 그렇다고 알려 준다.
interface Props {
  jobRoleName: string
  before: Quadrant | null
  after: Quadrant | null
  changed: boolean
}

defineProps<Props>()

const TONE_CLASSES: Record<QuadrantTone, string> = {
  primary: 'text-primary-600',
  warning: 'text-warning-600',
  neutral: 'text-ink-soft',
}

function look(value: Quadrant | null): { text: string; tone: string } {
  const info = quadrantInfo(value)
  return {
    // 근거가 없으면 이름 자체가 "근거 부족"이라 뒤에 같은 말을 또 붙이지 않는다.
    text: value ? `${info.label} · ${QUADRANT_HINTS[value]}` : info.label,
    tone: TONE_CLASSES[info.tone],
  }
}
</script>

<template>
  <p class="flex flex-wrap items-baseline gap-x-2 text-body-md text-ink-soft">
    <span>{{ jobRoleName }} 4분면</span>
    <template v-if="changed">
      <span :class="look(before).tone">{{ look(before).text }}</span>
      <span aria-hidden="true">→</span>
      <span class="sr-only">에서</span>
    </template>
    <strong :class="cn('font-bold', look(after).tone)">{{ look(after).text }}</strong>
    <span v-if="!changed" class="text-label text-ink-muted">자리는 그대로예요</span>
  </p>
</template>
