<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { getAnalysisBriefing, normalizeBriefing } from '@/api/analyses'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import { AI_STAGES } from '@/utils/aiWaitStages'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import { useAiJob } from '@/composables/useAiJob'
import type { RawBriefing } from '@/types/analysis'
import AnalysisCardTitle from './AnalysisCardTitle.vue'
import BriefingResult from './BriefingResult.vue'

// S-10 AI 브리핑(Figma "AI 브리핑"). 서버가 계산한 점수를 AI 가 풀어 쓴 해석·불확실성·확인 질문을 보여 준다.
// 화면에 들어오면(분석이 바뀔 때도) GET /analyses/{id}/briefing 으로 이미 요청한 브리핑이 있는지 먼저 본다(조회는 AI 를 부르지 않고 한도도 쓰지 않는다).
// 있으면 그 작업을 이어 붙인다: 끝났으면 결과를, 진행 중이면 폴링을, 실패했으면 오류·재시도를 보여 준다.
// 없거나(204) 조회에 실패하면 지금처럼 버튼을 보여 준다. 새 요청은 재요청마다 호출 한도를 쓰므로(화면 설계서 확인 필요 8번) 자동으로 보내지 않고 버튼을 눌렀을 때만 보낸다.
// AI 가 실패해도 점수·4분면·표는 이 카드 밖에 그대로 보인다. 아래 "실험 제안으로"는 S-12 로 간다.
interface Props {
  analysisId: number
  /** 최신 분석일 때만 요청할 수 있다 */
  current?: boolean
  /** "실험 제안으로"가 가는 곳(고른 직무를 같이 넘긴다) */
  proposalTo: RouteLocationRaw
}

const { analysisId, current = true } = defineProps<Props>()

const ai = useAiJob<RawBriefing>()

// 이미 받은 브리핑이 있는지 조회하는 중이면 true. 이 동안은 "AI 브리핑 받기" 버튼을 감춰서, 곧 결과로 바뀔 버튼이 깜빡이지 않게 한다.
const isChecking = ref(false)
let checkToken = 0
let checkController: AbortController | null = null

// 이 분석에서 요청한 적 있는 브리핑 작업을 찾아 이어 붙인다. 조회가 실패하면 조용히 버튼으로 돌아간다.
async function loadSaved(id: number) {
  const token = ++checkToken
  checkController?.abort() // 이전 분석의 조회가 아직 오는 중이면 끊는다
  const controller = new AbortController()
  checkController = controller
  ai.discard() // 다른 분석으로 바뀌면 이전 분석의 브리핑은 버린다(서버 작업은 그대로 둔다).
  isChecking.value = true
  try {
    const job = await getAnalysisBriefing(id, controller.signal)
    if (token !== checkToken || !job) return
    await ai.open(job.id, 'BRIEFING', { snapshotId: id }, () => token === checkToken)
  } catch {
    // 조회 실패는 크게 알리지 않는다. 버튼으로 요청해도 같은 키라 한도를 다시 쓰지 않는다.
  } finally {
    if (token === checkToken) {
      isChecking.value = false
      checkController = null
    }
  }
}

watch(() => analysisId, loadSaved, { immediate: true })

// 카드가 사라지면(화면 이탈) 조회를 끊고 토큰을 바꾼다. useAiJob 의 정리는 이미 끝났으므로,
// 늦게 온 조회 응답이 ai.open 으로 폴링을 다시 시작하지 못하게 여기서 막는다(PR #547 Codex P2).
onScopeDispose(() => {
  checkToken++
  checkController?.abort()
  checkController = null
})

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
        <p v-if="briefing" class="text-xs font-semibold text-primary-600" role="status">
          AI 분석이 끝났어요
        </p>
      </AnalysisCardTitle>
    </template>

    <BriefingResult v-if="briefing" :briefing="briefing" />
    <div v-else class="flex flex-wrap items-center gap-3">
      <p class="text-sm text-ink-soft">
        서버가 계산한 점수를 AI가 풀어서 설명해 드려요. 점수는 AI가 바꾸지 않아요.
      </p>
      <BaseButton
        v-if="!isChecking"
        size="sm"
        :disabled="!current || busy"
        :loading="busy"
        loading-text="만드는 중…"
        @click="request"
      >
        AI 브리핑 받기
      </BaseButton>
      <AiQuotaNotice />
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
      <BaseButton class="ml-auto" variant="secondary" size="sm" :to="proposalTo"
        >실험 제안으로</BaseButton
      >
    </div>
  </BaseCard>
</template>
