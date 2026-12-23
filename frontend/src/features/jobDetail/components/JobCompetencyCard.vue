<script setup lang="ts">
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import type { JobRoleCompetency } from '@/types/jobRole'
import type { CompetencyFit } from '../jobFit'
import JobCompetencyRow from './JobCompetencyRow.vue'

// S-18 "핵심 역량별 내 기록"(12/23). 내 기록을 읽기 전이거나 비회원이면 역량 이름만 칩으로 보인다.
interface Props {
  competencies: JobRoleCompetency[]
  fits: CompetencyFit[]
  hasRecords: boolean
  jobRoleId: number
}

defineProps<Props>()
</script>

<template>
  <BaseCard :title="hasRecords ? '핵심 역량별 내 기록' : '핵심 역량'">
    <p v-if="!competencies.length" class="text-sm text-ink-muted">등록된 핵심 역량이 없어요.</p>
    <ul v-else-if="hasRecords && fits.length" class="divide-y divide-line-soft">
      <JobCompetencyRow
        v-for="fit in fits"
        :key="fit.competencyId"
        :fit="fit"
        :job-role-id="jobRoleId"
      />
    </ul>
    <ul v-else class="flex flex-wrap gap-2">
      <li v-for="c in competencies" :key="c.competencyId ?? c.name" class="max-w-full min-w-0">
        <BaseChip>{{ c.name }}</BaseChip>
      </li>
    </ul>
  </BaseCard>
</template>
