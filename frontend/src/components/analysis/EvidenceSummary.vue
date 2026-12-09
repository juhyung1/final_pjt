<script setup lang="ts">
import { scoreFixedText } from '@/api/analyses'
import type { AnalysisScore } from '@/types/analysis'
import { shortDate } from '@/utils/analysisEvidence'

// S-11 위쪽 요약(Figma): 해 본 정도·다시 하고 싶은 정도 두 칸(22px 굵게 primary-800)과 "기간 12/01 - 12/14 · 근거 9건".
interface Props {
  role: AnalysisScore
  periodStart?: string
  periodEnd?: string
}

const { periodStart = '', periodEnd = '' } = defineProps<Props>()

const BOX = 'flex min-w-0 flex-1 flex-col gap-0.5 rounded-row bg-surface-soft p-3'
const VALUE = 'font-body text-xl font-bold text-primary-800'
</script>

<template>
  <div class="flex flex-col gap-3.5">
    <dl class="m-0 flex gap-2.5">
      <div :class="BOX">
        <dt class="text-xs text-ink-soft">해 본 정도</dt>
        <dd :class="[VALUE, 'm-0']">{{ scoreFixedText(role.experienceScore) }}</dd>
      </div>
      <div :class="BOX">
        <dt class="text-xs text-ink-soft">다시 하고 싶은 정도</dt>
        <dd :class="[VALUE, 'm-0']">{{ scoreFixedText(role.preferenceScore) }}</dd>
      </div>
    </dl>
    <p class="text-xs text-ink-muted">
      <template v-if="periodStart"
        >기간 {{ shortDate(periodStart) }} - {{ shortDate(periodEnd) }} · </template
      >근거 {{ role.evidenceCount }}건
    </p>
  </div>
</template>
