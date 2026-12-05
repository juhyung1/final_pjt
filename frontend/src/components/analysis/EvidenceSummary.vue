<script setup lang="ts">
import { scoreText } from '@/api/analyses'
import type { AnalysisScore } from '@/types/analysis'
import QuadrantBadge from './QuadrantBadge.vue'

// S-11 위쪽 요약: 구분 · 해본 정도 · 다시 하고 싶은 정도 · 근거 수 · 기간.
interface Props {
  role: AnalysisScore
  periodStart?: string
  periodEnd?: string
}

const { periodStart = '', periodEnd = '' } = defineProps<Props>()

const ROW = 'flex items-center justify-between gap-3 text-body-sm'
const TERM = 'text-ink-muted'
const DESC = 'm-0 text-right font-semibold text-ink'
</script>

<template>
  <dl class="m-0 flex flex-col gap-2">
    <div :class="ROW">
      <dt :class="TERM">구분</dt>
      <dd :class="DESC"><QuadrantBadge :quadrant="role.quadrant" /></dd>
    </div>
    <div :class="ROW">
      <dt :class="TERM">해본 정도</dt>
      <dd :class="[DESC, role.experienceScore === null && 'text-ink-muted']">
        {{ scoreText(role.experienceScore) }}
      </dd>
    </div>
    <div :class="ROW">
      <dt :class="TERM">다시 하고 싶은 정도</dt>
      <dd :class="[DESC, role.preferenceScore === null && 'text-ink-muted']">
        {{ scoreText(role.preferenceScore) }}
      </dd>
    </div>
    <div :class="ROW">
      <dt :class="TERM">근거 수</dt>
      <dd :class="DESC">{{ role.evidenceCount }}건</dd>
    </div>
    <div v-if="periodStart" :class="ROW">
      <dt :class="TERM">기간</dt>
      <dd :class="DESC">{{ periodStart }} ~ {{ periodEnd }}</dd>
    </div>
  </dl>
</template>
