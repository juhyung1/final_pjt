<script setup lang="ts">
import { formatPeriodRange } from '@/api/challengeView'

// 챌린지의 직무·기간·목표를 이름-값 줄로 보여 준다. 목록 카드(S-26)와 상세 머리(S-27)가 함께 쓴다.
interface Props {
  jobRoleName: string
  startDate: string
  endDate: string
  targetCount: number
  /** 목록 카드에서 참여 중일 때만 "(지금 N건)" 을 덧붙인다. */
  achieved?: number
}

defineProps<Props>()
</script>

<template>
  <dl class="m-0 flex flex-col gap-1 text-sm text-ink-muted">
    <div v-if="jobRoleName" class="flex gap-2">
      <dt class="min-w-10 flex-none">직무</dt>
      <dd class="m-0 min-w-0 text-ink">{{ jobRoleName }}</dd>
    </div>
    <div class="flex gap-2">
      <dt class="min-w-10 flex-none">기간</dt>
      <dd class="m-0 min-w-0 text-ink">{{ formatPeriodRange(startDate, endDate) }}</dd>
    </div>
    <div class="flex gap-2">
      <dt class="min-w-10 flex-none">목표</dt>
      <dd class="m-0 min-w-0 text-ink">
        {{ targetCount }}건<template v-if="achieved !== undefined">
          (지금 {{ achieved }}건)</template
        >
      </dd>
    </div>
  </dl>
</template>
