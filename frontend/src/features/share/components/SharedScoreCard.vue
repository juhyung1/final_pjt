<script setup lang="ts">
import QuadrantBadge from '@/components/analysis/QuadrantBadge.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { holdReasonText, scoreText } from '@/api/analyses'
import type { QuadrantInfo } from '@/types/analysis'
import type { SharedAnalysis } from '@/types/share'

// 멘토 화면의 "두 가지 점수": 점수가 있으면 두 값과 4분면, 보류면 보류 이유. 마지막 줄에 근거 개수.
interface Props {
  result: SharedAnalysis
  isHold: boolean
  quadrant: QuadrantInfo | null
}

const { result, isHold, quadrant } = defineProps<Props>()
</script>

<template>
  <BaseCard title="두 가지 점수">
    <p v-if="isHold" class="flex flex-wrap items-center gap-2 text-body-sm text-ink">
      <QuadrantBadge :quadrant="null" />
      <span>{{ holdReasonText(result.holdReason) }}</span>
    </p>
    <template v-else>
      <dl class="m-0 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div class="flex flex-col gap-1">
          <dt class="text-body-sm text-ink-muted">해본 정도</dt>
          <dd class="m-0 font-number text-display font-bold text-ink">
            {{ scoreText(result.experienceScore)
            }}<small class="ml-1 text-body-sm font-normal text-ink-muted">/ 100</small>
          </dd>
        </div>
        <div class="flex flex-col gap-1">
          <dt class="text-body-sm text-ink-muted">다시 하고 싶은 정도</dt>
          <dd class="m-0 font-number text-display font-bold text-ink">
            {{ scoreText(result.preferenceScore)
            }}<small class="ml-1 text-body-sm font-normal text-ink-muted">/ 100</small>
          </dd>
        </div>
      </dl>
      <p v-if="quadrant" class="flex flex-wrap items-center gap-2 text-body-sm text-ink">
        <QuadrantBadge :quadrant="result.quadrant" />
        <span>{{ quadrant.description }}</span>
      </p>
    </template>
    <p class="text-body-sm text-ink-muted">
      근거 {{ result.evidenceCount }}건을 바탕으로 계산했어요.
    </p>
  </BaseCard>
</template>
