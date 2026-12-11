<script setup lang="ts">
import { holdReasonText } from '@/api/analyses'
import BaseChip from '@/components/common/BaseChip.vue'
import type { AnalysisScore } from '@/types/analysis'
import { cn } from '@/utils/cn'

// S-10 4분면 카드 아래 "보류" 줄(Figma: 회색 점 + 직무 이름 + 보류 칩 + 이유). 누르면 S-11 근거 패널이 열린다.
interface Props {
  held: AnalysisScore[]
  selectedId?: number | null
}

const { held, selectedId = null } = defineProps<Props>()
defineEmits<{ (e: 'select', jobRoleId: number): void }>()
</script>

<template>
  <ul
    v-if="held.length"
    class="m-0 flex list-none flex-col gap-2 p-0"
    aria-label="근거가 부족한 직무"
  >
    <li v-for="score in held" :key="score.jobRoleId">
      <button
        type="button"
        :class="
          cn(
            'flex w-full cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-line bg-surface-soft p-3 text-left font-body md:flex-nowrap md:gap-y-0',
            score.jobRoleId === selectedId && 'border-primary-600',
          )
        "
        :aria-pressed="score.jobRoleId === selectedId"
        @click="$emit('select', score.jobRoleId)"
      >
        <span class="size-3 shrink-0 rounded-full bg-dot-hold" aria-hidden="true"></span>
        <span class="text-label font-semibold text-ink-soft">{{ score.jobRoleName }}</span>
        <BaseChip tone="neutral">근거 부족</BaseChip>
        <!-- 좁은 화면에서는 설명을 다음 줄 전체 폭에 둬서 좁은 열에 눌리지 않게 한다. -->
        <span class="min-w-0 basis-full pl-5.5 text-xs text-ink-soft md:flex-1 md:basis-0 md:pl-0">
          {{ holdReasonText(score.holdReason) }}
        </span>
      </button>
    </li>
  </ul>
</template>
