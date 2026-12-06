<script setup lang="ts">
import { holdReasonText, scoreFixedText } from '@/api/analyses'
import BaseCard from '@/components/common/BaseCard.vue'
import type { AnalysisScore } from '@/types/analysis'
import { cn } from '@/utils/cn'
import AnalysisCardTitle from './AnalysisCardTitle.vue'

// S-10 "표로 보기" 카드: 직무 · 해본 정도 · 다시 하고 싶은 정도 · 근거 수 · 보류 이유(칸 너비 150·110·150·80·나머지).
// 4분면과 같은 값이다. 행(직무 이름 버튼)을 누르면 S-11 근거 패널이 열린다.
interface Props {
  scores: AnalysisScore[]
  selectedId?: number | null
}

const { selectedId = null } = defineProps<Props>()
defineEmits<{ (e: 'select', jobRoleId: number): void }>()

const HEAD = 'px-3 py-2.75 text-left text-label font-semibold text-ink-soft'
const CELL = 'px-3 py-2.75 text-left align-top text-label'
</script>

<template>
  <BaseCard gap="md">
    <template #header>
      <AnalysisCardTitle title="표로 보기" hint="4분면과 같은 값 · 화면 읽기 프로그램용" />
    </template>
    <div class="overflow-x-auto">
      <table class="w-full min-w-170 table-fixed border-collapse text-ink">
        <caption class="sr-only">
          직무별 분석 점수
        </caption>
        <thead>
          <tr class="border-b border-line-soft bg-surface-soft">
            <th scope="col" :class="cn(HEAD, 'w-37.5')">직무</th>
            <th scope="col" :class="cn(HEAD, 'w-27.5')">해본 정도</th>
            <th scope="col" :class="cn(HEAD, 'w-37.5')">다시 하고 싶은 정도</th>
            <th scope="col" :class="cn(HEAD, 'w-20')">근거 수</th>
            <th scope="col" :class="HEAD">보류 이유</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="score in scores"
            :key="score.jobRoleId"
            :class="
              cn(
                'cursor-pointer border-b border-line-soft',
                score.jobRoleId === selectedId && 'bg-primary-50',
              )
            "
            @click="$emit('select', score.jobRoleId)"
          >
            <th scope="row" :class="cn(CELL, 'font-semibold')">
              <button
                type="button"
                class="cursor-pointer border-0 bg-transparent p-0 text-left font-body text-label font-semibold text-ink"
                :aria-pressed="score.jobRoleId === selectedId"
                :aria-label="`${score.jobRoleName} 근거 보기`"
                @click.stop="$emit('select', score.jobRoleId)"
              >
                {{ score.jobRoleName }}
              </button>
            </th>
            <td :class="cn(CELL, score.experienceScore === null && 'text-ink-faint')">
              {{ scoreFixedText(score.experienceScore) }}
            </td>
            <td :class="cn(CELL, score.preferenceScore === null && 'text-ink-faint')">
              {{ scoreFixedText(score.preferenceScore) }}
            </td>
            <td :class="CELL">{{ score.evidenceCount }}</td>
            <td :class="CELL">{{ holdReasonText(score.holdReason) || '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </BaseCard>
</template>
