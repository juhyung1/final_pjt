<script setup>
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { normalizePostingHelper } from '@/api/postingHelper'
import { requirementTypeLabel } from '@/api/postings'
import { useAiJob } from '@/composables/useAiJob'
import { useAuthStore } from '@/stores/auth'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'

// S-20 사이드의 "AI 공고 도우미". 한 번 요청으로 C4(한 줄 요약 + 내 공백 역량 3개)와 C3(예상 면접 질문 + 답할 경험)를 받는다.
// 공백 역량은 서버가 내 경험 기록과 비교해 정한 값이고, AI 는 그 역량마다 문장만 쓴다.
// 요청 한 번이 하루 AI 한도를 쓰므로 화면에 들어올 때 자동으로 요청하지 않고 버튼을 눌렀을 때만 요청한다.
const props = defineProps({
  postingId: { type: [Number, String], required: true },
  // 승인된 요구 역량이 있는 공고만 쓸 수 있다 (서버도 409 로 막는다)
  ready: { type: Boolean, default: true },
})

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const ai = useAiJob()

// 다른 공고로 바뀌면 이전 공고의 결과는 버린다(서버 작업은 그대로 둔다).
watch(
  () => props.postingId,
  () => ai.cancel(),
)

const busy = computed(() => ['pending', 'running'].includes(ai.status.value))
const helper = computed(() =>
  ai.status.value === 'succeeded' ? normalizePostingHelper(ai.result.value) : null,
)

// 같은 공고를 다시 열면 서버가 처음 작업을 돌려줘서 한도를 다시 쓰지 않는다.
// 경험을 더한 뒤 새로 받고 싶을 때만 "다시 받기"로 새 키를 보낸다.
function request(fresh = false) {
  const key = `posting-helper-${props.postingId}${fresh ? `-${Date.now()}` : ''}`
  ai.start('POSTING_HELPER', { postingId: Number(props.postingId) }, { idempotencyKey: key })
}

// 자소서 초안·첨삭은 S-34 로 넘어간다. 요청은 그 화면에서 문항을 입력한 뒤에만 만든다.
function openCoverLetter() {
  router.push({ name: 'CoverLetter', params: { id: props.postingId } })
}

const loginTarget = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))
</script>

<template>
  <BaseCard title="AI 공고 도우미">
    <div class="helper">
      <p class="helper__desc">
        이 공고를 한 줄로 요약하고, 내 기록과 비교한 공백 역량과 예상 면접 질문을 알려 드려요. 역량과 숫자는 서버가
        계산하고, AI는 문장만 써요.
      </p>

      <p v-if="!auth.isLoggedIn" class="helper__hint">
        로그인하면 쓸 수 있어요.
        <RouterLink :to="loginTarget">로그인하기</RouterLink>
      </p>
      <p v-else-if="!ready" class="helper__hint">
        요구 역량을 검수하고 있는 공고라 아직 쓸 수 없어요.
      </p>
      <template v-else>
        <div v-if="!helper" class="helper__actions">
          <BaseButton :disabled="busy" :loading="busy" @click="request()">AI 도우미 받기</BaseButton>
        </div>

        <p class="helper__cover">
          <BaseButton size="sm" variant="secondary" @click="openCoverLetter">자소서 초안 만들기</BaseButton>
          <span class="helper__hint">문항을 넣으면 내 경험으로 초안을 쓰고, 내가 쓴 글도 첨삭해요.</span>
        </p>

        <AiStatus :status="ai.status.value" :error="ai.error.value" @retry="ai.retry()">
          AI 도우미가 안 돼도 공고 본문과 요구 역량은 그대로 보여 드려요.
        </AiStatus>
      </template>

      <div v-if="helper" class="result">
        <p v-if="helper.summary" class="result__summary">{{ helper.summary }}</p>

        <section aria-labelledby="helper-gaps">
          <h3 id="helper-gaps" class="result__title">이 공고에서 내 공백 역량</h3>
          <p v-if="!helper.hasExperience" class="helper__hint">
            아직 경험 기록이 없어서 요구 역량이 모두 공백이에요.
            <RouterLink :to="{ name: 'ExperienceNew' }">경험 기록하기</RouterLink>
          </p>
          <p v-if="helper.gaps.length === 0" class="helper__hint">
            이 공고의 요구 역량은 모두 내 기록에 근거가 있어요.
          </p>
          <ul v-else class="gaps">
            <li v-for="gap in helper.gaps" :key="gap.competencyId" class="gap">
              <p class="gap__head">
                <span class="gap__name">{{ gap.competencyName }}</span>
                <span class="tag" :class="`tag--${gap.requirementType.toLowerCase()}`">
                  {{ requirementTypeLabel(gap.requirementType) }}
                </span>
              </p>
              <p v-if="gap.sentence" class="gap__text">{{ gap.sentence }}</p>
            </li>
          </ul>
        </section>

        <section aria-labelledby="helper-questions">
          <h3 id="helper-questions" class="result__title">예상 면접 질문</h3>
          <ol class="questions">
            <li v-for="(q, i) in helper.questions" :key="i" class="question">
              <p class="question__text">{{ q.question }}</p>
              <p v-if="q.requirements.length" class="question__refs">
                공고 요구:
                <span v-for="r in q.requirements" :key="r.id" class="chip">{{ r.name }}</span>
              </p>
              <div v-if="q.experiences.length" class="question__answer">
                <p class="question__refs">
                  답할 소재:
                  <RouterLink
                    v-for="e in q.experiences"
                    :key="e.id"
                    class="chip chip--link"
                    :to="{ name: 'ExperienceDetail', params: { id: e.id } }"
                  >
                    {{ e.name }}
                  </RouterLink>
                </p>
                <p v-if="q.answerHint" class="question__hint">{{ q.answerHint }}</p>
              </div>
              <p v-else class="question__none">연결할 내 경험이 아직 없어요.</p>
            </li>
          </ol>
        </section>

        <p class="helper__note">
          AI가 쓴 문장이에요. 근거로 보인 공고 요구와 경험은 서버가 확인했어요.
          <BaseButton size="sm" variant="secondary" :disabled="busy" @click="request(true)">
            다시 받기
          </BaseButton>
        </p>
      </div>
    </div>
  </BaseCard>
</template>

<style scoped>
.helper {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.helper__desc,
.helper__hint,
.helper__note {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.helper__cover {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-1);
}

.helper__note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.result {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.result__summary {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.result__title {
  margin-bottom: var(--space-2);
  font-size: var(--font-size-md);
}

.gaps,
.questions {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.questions {
  padding-left: var(--space-5);
  list-style: decimal;
}

.gap__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.gap__name {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.gap__text,
.question__hint {
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-neutral-700);
  overflow-wrap: anywhere;
}

.question__text {
  overflow-wrap: anywhere;
}

.question__refs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-2);
  margin-top: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.question__none {
  margin-top: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.tag,
.chip {
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-neutral-100);
  font-size: var(--font-size-xs);
  color: var(--color-neutral-700);
  overflow-wrap: anywhere;
}

.tag--required {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.tag--preferred {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.chip--link {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}
</style>
