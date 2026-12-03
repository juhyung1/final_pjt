<script setup>
import { computed, ref, watch } from 'vue'
import { normalizeBriefing } from '@/api/analyses'
import { findCheckinExperiences } from '@/api/checkins'
import { useAiJob } from '@/composables/useAiJob'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'

// S-10 AI 브리핑. 서버가 계산한 점수를 AI 가 풀어 쓴 해석·불확실성·확인 질문을 보여 준다.
// 이전 결과를 다시 불러올 API 가 없고 재요청마다 호출 한도를 쓰므로(화면 설계서 확인 필요 8번),
// 화면에 들어올 때 자동으로 요청하지 않고 버튼을 눌렀을 때만 요청한다.
// AI 가 실패해도 점수·4분면·표는 이 카드 밖에 그대로 보인다.
const props = defineProps({
  analysisId: { type: Number, required: true },
  current: { type: Boolean, default: true }, // 최신 분석일 때만 요청할 수 있다
})

const ai = useAiJob()

// 다른 분석으로 바뀌면 이전 분석의 브리핑은 버린다(서버 작업은 그대로 둔다).
watch(
  () => props.analysisId,
  () => ai.cancel(),
)

const busy = computed(() => ['pending', 'running'].includes(ai.status.value))
const briefing = computed(() =>
  ai.status.value === 'succeeded' ? normalizeBriefing(ai.result.value) : null,
)

// 체크인 근거(CHK-n)가 달린 경험 기록 id. 브리핑 결과에는 체크인 id 만 있어서 내 체크인 목록을 쪽 단위로 읽어 잇는다.
// 못 찾은 체크인(지워짐·오류)은 링크 없이 이름만 보인다.
const checkinExperience = ref({})
let checkinSeq = 0
watch(briefing, async (value) => {
  const seq = ++checkinSeq
  if (!value) {
    checkinExperience.value = {}
    return
  }
  const ids = [
    ...new Set(
      value.claims.flatMap((c) => c.evidences.map((e) => e.checkinId)).filter((id) => id != null),
    ),
  ]
  if (!ids.length) {
    checkinExperience.value = {}
    return
  }
  let found = new Map()
  try {
    found = await findCheckinExperiences(ids)
  } catch {
    // 링크만 못 거는 것이라 브리핑은 그대로 보여 준다.
  }
  if (seq !== checkinSeq) return
  checkinExperience.value = Object.fromEntries(found)
})

function evidenceExperienceId(evidence) {
  if (evidence.experienceId != null) return evidence.experienceId
  if (evidence.checkinId != null) return checkinExperience.value[evidence.checkinId] ?? null
  return null
}

// 분석마다 같은 Idempotency-Key 를 보낸다. 이미 받은 브리핑이 있으면 서버가 그 작업을 돌려줘서 한도를 다시 쓰지 않는다.
// 그래서 같은 분석에서 "다시 받기"는 없다. 새 브리핑은 다시 분석한 뒤(새 분석 id) 받는다.
function request() {
  ai.start(
    'BRIEFING',
    { snapshotId: props.analysisId },
    { idempotencyKey: `briefing-${props.analysisId}` },
  )
}
</script>

<template>
  <BaseCard title="AI 브리핑">
    <div class="briefing">
      <p class="briefing__desc">
        서버가 계산한 점수를 AI가 풀어서 설명해 드려요. 점수는 AI가 바꾸지 않아요.
      </p>

      <div class="briefing__actions">
        <BaseButton v-if="!briefing" :disabled="!current || busy" :loading="busy" @click="request">
          AI 브리핑 받기
        </BaseButton>
        <RouterLink :to="{ name: 'ExperimentProposal' }" class="briefing__link">
          실험 제안 받기
        </RouterLink>
      </div>
      <p v-if="!current" class="briefing__hint">
        기록이 바뀐 분석에서는 받을 수 없어요. 먼저 다시 분석해 주세요.
      </p>

      <AiStatus :status="ai.status.value" :error="ai.error.value" @retry="ai.retry()" />

      <div v-if="briefing" class="result">
        <p v-if="briefing.summary" class="result__summary">{{ briefing.summary }}</p>

        <section v-if="briefing.claims.length" aria-labelledby="briefing-claims">
          <h3 id="briefing-claims" class="result__title">해석</h3>
          <ul class="claims">
            <li v-for="claim in briefing.claims" :key="claim.key" class="claim">
              <p>{{ claim.text }}</p>
              <ul v-if="claim.evidences.length" class="claim__evidences" aria-label="근거">
                <li v-for="evidence in claim.evidences" :key="evidence.raw">
                  <RouterLink
                    v-if="evidenceExperienceId(evidence) !== null"
                    :to="{
                      name: 'ExperienceDetail',
                      params: { id: evidenceExperienceId(evidence) },
                    }"
                    class="chip chip--link"
                  >
                    근거 {{ evidence.raw }}
                  </RouterLink>
                  <span v-else class="chip">근거 {{ evidence.raw }}</span>
                </li>
              </ul>
            </li>
          </ul>
        </section>

        <section v-if="briefing.uncertainties.length" aria-labelledby="briefing-uncertain">
          <h3 id="briefing-uncertain" class="result__title">불확실한 점</h3>
          <ul class="bullets">
            <li v-for="text in briefing.uncertainties" :key="text">{{ text }}</li>
          </ul>
        </section>

        <section v-if="briefing.nextQuestions.length" aria-labelledby="briefing-questions">
          <h3 id="briefing-questions" class="result__title">확인 질문</h3>
          <ul class="bullets">
            <li v-for="text in briefing.nextQuestions" :key="text">{{ text }}</li>
          </ul>
        </section>
      </div>
    </div>
  </BaseCard>
</template>

<style scoped>
.briefing {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.briefing__desc,
.briefing__hint {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.briefing__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.briefing__link {
  font-size: var(--font-size-sm);
}

.result {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.result__summary {
  font-weight: var(--font-weight-medium);
}

.result__title {
  margin-bottom: var(--space-2);
  font-size: var(--font-size-md);
}

.claims {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.claim {
  padding: var(--space-3);
  background: var(--color-neutral-50);
  border-radius: var(--radius-md);
}

.claim__evidences {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.chip {
  display: inline-block;
  padding: 2px var(--space-2);
  background: var(--color-neutral-100);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  color: var(--color-neutral-700);
}

.chip--link {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.bullets {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding-left: var(--space-4);
  list-style: disc;
}
</style>
