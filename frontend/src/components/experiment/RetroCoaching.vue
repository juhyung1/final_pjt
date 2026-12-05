<script setup lang="ts">
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { AiJobError, AiJobStatus } from '@/types/ai'
import type { Coaching, CoachingEvidence } from '@/types/experiment'

// S-15 저장 뒤의 AI 회고 코칭 카드. 요약·근거가 붙은 문장·다음 행동을 보여 주고, 실패하면 다시 시도만 보여 준다.
// 경험(EXP)은 S-08 로, 회고(RETRO)는 이 실험(S-14)으로 잇고 체크인(CHK)은 이름만 보여 준다.
interface Props {
  status: AiJobStatus
  error: AiJobError | null
  coaching: Coaching | null
}

defineProps<Props>()
defineEmits<{ (e: 'retry'): void }>()

const EVIDENCE_LABELS: Record<string, string> = { EXP: '경험', RETRO: '회고', CHK: '체크인' }

function evidenceLabel(evidence: CoachingEvidence): string {
  const base = EVIDENCE_LABELS[evidence.kind] ?? '근거'
  const number = evidence.raw.split('-')[1]
  return evidence.kind === 'RETRO' || !number ? base : `${base} ${number}`
}

const CHIP_LINK =
  'inline-block rounded-full bg-primary-soft px-3 py-0.5 text-caption text-primary-ink no-underline'
const CHIP_PLAIN =
  'inline-block rounded-full bg-chip-neutral px-3 py-0.5 text-caption text-ink-soft'
</script>

<template>
  <BaseCard title="AI 회고 코칭">
    <AiStatus :status="status" :error="error" @retry="$emit('retry')">
      회고는 이미 저장됐어요. 코칭만 다시 시도해 볼 수 있어요.
    </AiStatus>

    <div v-if="coaching" class="mt-1 flex flex-col gap-4">
      <p v-if="coaching.summary" class="break-words">{{ coaching.summary }}</p>

      <section v-if="coaching.claims.length" aria-labelledby="coach-claims">
        <h3 id="coach-claims" class="mb-2 text-body-md font-semibold text-ink">
          전후로 달라진 근거
        </h3>
        <ul class="flex flex-col gap-3 break-words">
          <li v-for="claim in coaching.claims" :key="claim.key">
            <p>{{ claim.text }}</p>
            <ul v-if="claim.evidences.length" class="mt-1 flex flex-wrap gap-1">
              <li v-for="evidence in claim.evidences" :key="evidence.raw">
                <RouterLink
                  v-if="evidence.experienceId"
                  :class="CHIP_LINK"
                  :to="{ name: 'ExperienceDetail', params: { id: evidence.experienceId } }"
                >
                  {{ evidenceLabel(evidence) }}
                </RouterLink>
                <RouterLink
                  v-else-if="evidence.experimentId"
                  :class="CHIP_LINK"
                  :to="{ name: 'ExperimentDetail', params: { id: evidence.experimentId } }"
                >
                  {{ evidenceLabel(evidence) }}
                </RouterLink>
                <span v-else :class="CHIP_PLAIN">
                  {{ evidenceLabel(evidence) }}
                </span>
              </li>
            </ul>
          </li>
        </ul>
      </section>

      <section v-if="coaching.nextActions.length" aria-labelledby="coach-next">
        <h3 id="coach-next" class="mb-2 text-body-md font-semibold text-ink">다음 행동</h3>
        <ol class="flex list-decimal flex-col gap-3 pl-5 break-words">
          <li v-for="(action, index) in coaching.nextActions" :key="index">{{ action }}</li>
        </ol>
      </section>
    </div>
  </BaseCard>
</template>
