<script setup lang="ts">
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import { AI_STAGES } from '@/utils/aiWaitStages'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import BaseCopyButton from '@/components/common/BaseCopyButton.vue'
import type { AiJobError, AiJobStatus } from '@/types/ai'
import type { Coaching, CoachingEvidence } from '@/types/experiment'

// S-15 저장 뒤의 AI 회고 코칭 카드(Figma "AI 회고 코칭": 안쪽 여백 24·간격 14). 제목 옆에 끝났다는 칩,
// "전후 근거"(연한 파랑 상자)와 "다음 행동"(연한 회색 상자)을 보여 주고, 실패하면 다시 시도만 보여 준다.
// 근거가 붙은 문장은 경험(EXP)은 S-08 로, 회고(RETRO)는 이 실험(S-14)으로 잇고 체크아웃(CHK)은 이름만 보여 준다.
interface Props {
  status: AiJobStatus
  error: AiJobError | null
  coaching: Coaching | null
  /** useAiJob 의 stoppedWaiting. true 면 같은 요청을 이어서 볼 수 있다(결과 다시 보기) */
  resumable?: boolean
}

defineProps<Props>()
defineEmits<{
  (e: 'retry'): void
  (e: 'restart'): void
  (e: 'cancel'): void
  (e: 'resume'): void
}>()

const EVIDENCE_LABELS: Record<string, string> = { EXP: '경험', RETRO: '회고', CHK: '체크아웃' }

function evidenceLabel(evidence: CoachingEvidence): string {
  const base = EVIDENCE_LABELS[evidence.kind] ?? '근거'
  const number = evidence.raw.split('-')[1]
  return evidence.kind === 'RETRO' || !number ? base : `${base} ${number}`
}

const BOX = 'flex flex-col gap-1.5 rounded-row p-3.5 text-label text-ink'
const BOX_TITLE = 'm-0 font-bold text-primary-800'
</script>

<template>
  <BaseCard gap="md">
    <template #header>
      <div class="flex items-center gap-2">
        <h2 class="font-heading text-title-sm text-ink">AI 회고 코칭</h2>
        <BaseStatus v-if="coaching" mark="done" class="ml-auto">AI 분석이 끝났어요.</BaseStatus>
      </div>
    </template>
    <AiStatus
      v-if="!coaching"
      :status="status"
      :error="error"
      feature="RETRO"
      :stages="AI_STAGES.retro"
      cancelable
      :resumable="resumable"
      @retry="$emit('retry')"
      @cancel="$emit('cancel')"
      @resume="$emit('resume')"
    >
      회고는 이미 저장됐어요. 코칭만 다시 시도해 볼 수 있어요.
    </AiStatus>
    <!-- 요청한 적이 없는 idle(그만 기다린 것이 아님)일 때만 새로 받는 길을 둔다. 그만 기다린 뒤에는 위 AiStatus 의 [결과 다시 보기]가 같은 요청을 이어서 보여 준다 -->
    <div
      v-if="!coaching && status === 'idle' && !resumable"
      class="flex flex-col items-start gap-2"
    >
      <p class="m-0 text-label text-ink-soft">코칭 요청을 멈췄어요. 회고는 이미 저장돼 있어요.</p>
      <BaseButton variant="secondary" size="sm" @click="$emit('restart')"
        >코칭 다시 받기</BaseButton
      >
    </div>

    <template v-if="coaching">
      <p v-if="coaching.summary" class="m-0 text-label text-ink wrap-anywhere">
        {{ coaching.summary }}
      </p>

      <section
        v-if="coaching.claims.length"
        :class="[BOX, 'bg-primary-50']"
        aria-labelledby="coach-claims"
      >
        <h3 id="coach-claims" :class="BOX_TITLE">전후 근거</h3>
        <div v-for="claim in coaching.claims" :key="claim.key">
          <p class="m-0 wrap-anywhere">{{ claim.text }}</p>
          <ul v-if="claim.evidences.length" class="m-0 mt-1 flex list-none flex-wrap gap-1 p-0">
            <li v-for="evidence in claim.evidences" :key="evidence.raw">
              <RouterLink
                v-if="evidence.experienceId"
                class="no-underline"
                :to="{ name: 'ExperienceDetail', params: { id: evidence.experienceId } }"
              >
                <BaseChip shape="pill">{{ evidenceLabel(evidence) }}</BaseChip>
              </RouterLink>
              <RouterLink
                v-else-if="evidence.experimentId"
                class="no-underline"
                :to="{ name: 'ExperimentDetail', params: { id: evidence.experimentId } }"
              >
                <BaseChip shape="pill">{{ evidenceLabel(evidence) }}</BaseChip>
              </RouterLink>
              <BaseChip v-else shape="pill" tone="neutral">{{ evidenceLabel(evidence) }}</BaseChip>
            </li>
          </ul>
        </div>
      </section>

      <section
        v-if="coaching.nextActions.length"
        :class="[BOX, 'bg-surface-soft']"
        aria-labelledby="coach-next"
      >
        <div class="flex items-center justify-between gap-2">
          <h3 id="coach-next" :class="BOX_TITLE">다음 행동</h3>
          <BaseCopyButton
            :text="coaching.nextActions.map((a) => `· ${a}`).join('\n')"
            aria-label="다음 행동 복사"
          />
        </div>
        <p v-for="(action, index) in coaching.nextActions" :key="index" class="m-0 wrap-anywhere">
          · {{ action }}
        </p>
      </section>
    </template>

    <AiQuotaNotice class="block" />
    <p class="text-xs text-ink-muted">
      AI가 실패하거나 시간이 오래 걸려도 회고는 저장돼 있어요. 이때는 "다시 시도"만 보여요.
    </p>
  </BaseCard>
</template>
