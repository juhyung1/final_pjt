<script setup lang="ts">
import { holdReasonText, scoreText } from '@/api/analyses'
import BaseButton from '@/components/common/BaseButton.vue'
import type { AnalysisScore } from '@/types/analysis'
import { cn } from '@/utils/cn'
import QuadrantBadge from './QuadrantBadge.vue'

// S-10 표 보기: 직무 · 해본 정도 · 다시 하고 싶은 정도 · 근거 수 · 보류 이유.
// 좁은 화면(640px 미만)에서는 한 줄이 카드 하나로 바뀌고, 칸 이름은 칸마다 넣어 둔 <span> 으로 보인다.
interface Props {
  scores: AnalysisScore[]
  selectedId?: number | null
}

const { selectedId = null } = defineProps<Props>()
defineEmits<{ (e: 'select', jobRoleId: number): void }>()

// 칸 공통 모양. 넓은 화면은 표 칸, 좁은 화면은 "이름 ... 값" 한 줄이 된다.
const CELL =
  'p-3 text-left align-top max-sm:flex max-sm:justify-between max-sm:gap-3 max-sm:p-0 max-sm:text-right'
const LABEL = 'text-body-sm font-normal text-ink-muted sm:hidden max-sm:text-left'
const HEAD = 'p-3 text-left align-top text-body-sm font-semibold whitespace-nowrap text-ink-muted'
</script>

<template>
  <table class="w-full border-collapse text-body-md text-ink max-sm:block">
    <caption class="sr-only">
      직무별 분석 점수
    </caption>
    <thead class="max-sm:sr-only">
      <tr>
        <th scope="col" :class="HEAD">직무</th>
        <th scope="col" :class="HEAD">구분</th>
        <th scope="col" :class="HEAD">해본 정도</th>
        <th scope="col" :class="HEAD">다시 하고 싶은 정도</th>
        <th scope="col" :class="HEAD">근거 수</th>
        <th scope="col" :class="HEAD">보류 이유</th>
        <th scope="col" :class="HEAD"><span class="sr-only">근거 보기</span></th>
      </tr>
    </thead>
    <tbody class="max-sm:block">
      <tr
        v-for="score in scores"
        :key="score.jobRoleId"
        :class="
          cn(
            'border-b border-line-card',
            'max-sm:mb-3 max-sm:flex max-sm:flex-col max-sm:gap-2 max-sm:rounded-row max-sm:border max-sm:bg-white max-sm:p-3',
            score.jobRoleId === selectedId &&
              'bg-primary-soft max-sm:border-primary max-sm:bg-primary-soft',
          )
        "
      >
        <th scope="row" :class="cn(CELL, 'font-semibold')">
          <span :class="LABEL">직무</span>
          <RouterLink
            class="text-primary"
            :to="{ name: 'JobDetail', params: { id: score.jobRoleId } }"
          >
            {{ score.jobRoleName }}
          </RouterLink>
        </th>
        <td :class="CELL">
          <span :class="LABEL">구분</span>
          <QuadrantBadge :quadrant="score.quadrant" />
        </td>
        <td :class="cn(CELL, score.experienceScore === null && 'text-ink-muted')">
          <span :class="LABEL">해본 정도</span>
          <span class="font-number">{{ scoreText(score.experienceScore) }}</span>
        </td>
        <td :class="cn(CELL, score.preferenceScore === null && 'text-ink-muted')">
          <span :class="LABEL">다시 하고 싶은 정도</span>
          <span class="font-number">{{ scoreText(score.preferenceScore) }}</span>
        </td>
        <td :class="CELL">
          <span :class="LABEL">근거 수</span>
          <span>{{ score.evidenceCount }}건</span>
        </td>
        <td :class="cn(CELL, 'text-body-sm text-ink-muted')">
          <span :class="LABEL">보류 이유</span>
          <span>{{ holdReasonText(score.holdReason) || '-' }}</span>
        </td>
        <td :class="cn(CELL, 'max-sm:justify-end')">
          <BaseButton
            size="sm"
            variant="secondary"
            :aria-label="`${score.jobRoleName} 근거 보기`"
            @click="$emit('select', score.jobRoleId)"
          >
            근거 보기
          </BaseButton>
        </td>
      </tr>
    </tbody>
  </table>
</template>
