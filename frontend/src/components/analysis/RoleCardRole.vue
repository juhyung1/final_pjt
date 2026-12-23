<script setup lang="ts">
import { computed } from 'vue'
import { QUADRANT_NAMES, holdReasonText } from '@/api/analyses'
import AxisBar from '@/components/analysis/AxisBar.vue'
import type { AnalysisScore } from '@/types/analysis'
import { cn } from '@/utils/cn'

// 직무 희망 카드(S-28)의 직무 한 칸(12/23): 큰 직무 이름과 역량 칩, 그 아래 4분면 이름을 유형처럼 크게 두고 축 막대 두 개.
// 새 점수를 만들지 않고 분석 값을 그대로 쓴다. 두 축 중 하나라도 없으면 유형은 "미확인"이고 보류 이유를 쓴다.
interface Props {
  role: AnalysisScore
  skills: string[]
  /** 직무가 둘이면 칸이 좁아 이름을 한 단계 작게 쓴다 */
  isCompact: boolean
}

const { role, skills, isCompact } = defineProps<Props>()

const typeName = computed(() => (role.quadrant ? QUADRANT_NAMES[role.quadrant] : '미확인'))
const hold = computed(() =>
  role.experienceScore === null || role.preferenceScore === null
    ? holdReasonText(role.holdReason)
    : '',
)
const experienceNote = computed(() =>
  role.experienceScore === null ? '' : `경험 기록 ${role.evidenceCount}건에서 확인했어요`,
)
const preferenceNote = computed(() =>
  role.preferenceScore === null ? '' : `체크아웃 ${role.preferenceDays}일에서 확인했어요`,
)
</script>

<template>
  <section class="flex min-w-0 flex-1 basis-48 flex-col gap-5">
    <div class="flex flex-col gap-3">
      <p class="text-xs font-semibold text-ink-on print:text-ink-muted">희망 직무</p>
      <h3
        :class="
          cn(
            'm-0 font-heading break-keep text-white print:text-ink',
            isCompact ? 'text-2xl' : 'text-display',
          )
        "
      >
        {{ role.jobRoleName }}
      </h3>
      <ul v-if="skills.length > 0" class="flex flex-wrap gap-2" aria-label="기록에서 확인한 역량">
        <li
          v-for="name in skills"
          :key="name"
          class="rounded-chip border border-white/30 px-2.5 py-1 text-xs text-white print:border-line print:text-ink"
        >
          {{ name }}
        </li>
      </ul>
    </div>
    <div class="mt-auto flex flex-col gap-4 border-t border-white/20 pt-5 print:border-line">
      <p class="font-heading text-2xl text-primary-300 print:text-primary-600">{{ typeName }}</p>
      <AxisBar
        axis="experience"
        tone="inverse"
        :value="role.experienceScore"
        :note="experienceNote"
      />
      <AxisBar
        axis="preference"
        tone="inverse"
        :value="role.preferenceScore"
        :note="preferenceNote"
      />
      <p v-if="hold" class="text-xs text-ink-on print:text-ink-muted">{{ hold }}</p>
    </div>
  </section>
</template>
