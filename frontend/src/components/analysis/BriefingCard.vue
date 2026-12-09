<script setup lang="ts">
import { computed, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { normalizeBriefing } from '@/api/analyses'
import AiStatus from '@/components/ai/AiStatus.vue'
import { AI_STAGES } from '@/utils/aiWaitStages'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import { useAiJob } from '@/composables/useAiJob'
import type { RawBriefing } from '@/types/analysis'
import AnalysisCardTitle from './AnalysisCardTitle.vue'
import BriefingResult from './BriefingResult.vue'

// S-10 AI 브리핑(Figma "AI 브리핑"). 서버가 계산한 점수를 AI 가 풀어 쓴 해석·불확실성·확인 질문을 보여 준다.
// 이전 결과를 다시 불러올 API 가 없고 재요청마다 호출 한도를 쓰므로(화면 설계서 확인 필요 8번),
// 화면에 들어올 때 자동으로 요청하지 않고 버튼을 눌렀을 때만 요청한다.
// AI 가 실패해도 점수·4분면·표는 이 카드 밖에 그대로 보인다. 아래 "AI 제안 받기 →"는 S-12 로 간다.
interface Props {
  analysisId: number
  /** 최신 분석일 때만 요청할 수 있다 */
  current?: boolean
  /** "AI 제안 받기 →"가 가는 곳(고른 직무를 같이 넘긴다) */
  proposalTo: RouteLocationRaw
}

const { analysisId, current = true } = defineProps<Props>()

const ai = useAiJob<RawBriefing>()

// 다른 분석으로 바뀌면 이전 분석의 브리핑은 버린다(서버 작업은 그대로 둔다).
watch(
  () => analysisId,
  () => ai.discard(),
)

const busy = computed(() => ['pending', 'running'].includes(ai.status.value))
const briefing = computed(() =>
  ai.status.value === 'succeeded' ? normalizeBriefing(ai.result.value) : null,
)

// 분석마다 같은 Idempotency-Key 를 보낸다. 이미 받은 브리핑이 있으면 서버가 그 작업을 돌려줘서 한도를 다시 쓰지 않는다.
// 그래서 같은 분석에서 "다시 받기"는 없다. 새 브리핑은 다시 분석한 뒤(새 분석 id) 받는다.
function request() {
  ai.start('BRIEFING', { snapshotId: analysisId }, { idempotencyKey: `briefing-${analysisId}` })
}
</script>

<template>
  <BaseCard gap="md">
    <template #header>
      <AnalysisCardTitle title="AI 브리핑">
        <BaseChip v-if="briefing" tone="success">AI 분석이 끝났어요.</BaseChip>
      </AnalysisCardTitle>
    </template>

    <BriefingResult v-if="briefing" :briefing="briefing" />
    <div v-else class="flex flex-wrap items-center gap-3">
      <p class="text-sm text-ink-soft">
        서버가 계산한 점수를 AI가 풀어서 설명해 드려요. 점수는 AI가 바꾸지 않아요.
      </p>
      <BaseButton
        :disabled="!current || busy"
        :loading="busy"
        loading-text="브리핑 만드는 중…"
        @click="request"
      >
        AI 브리핑 받기
      </BaseButton>
    </div>
    <p v-if="!current" class="text-xs text-ink-soft">
      기록이 바뀐 분석에서는 받을 수 없어요. 먼저 다시 분석해 주세요.
    </p>

    <AiStatus
      v-if="!briefing"
      :status="ai.status.value"
      :error="ai.error.value ?? undefined"
      feature="BRIEFING"
      :stages="AI_STAGES.analysis"
      cancelable
      :resumable="ai.stoppedWaiting.value"
      @retry="ai.retry()"
      @cancel="ai.cancel()"
      @resume="ai.resume()"
    />

    <div class="flex flex-wrap items-center gap-3">
      <p class="text-xs text-ink-muted">
        AI가 실패하거나 시간이 오래 걸려도 점수·4분면·표는 그대로 보여요.
      </p>
      <BaseButton class="ml-auto" :to="proposalTo">AI 제안 받기 →</BaseButton>
    </div>
  </BaseCard>
</template>
