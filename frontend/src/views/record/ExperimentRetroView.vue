<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fieldErrorMap, toApiError } from '@/api/http'
import {
  getExperiment,
  normalizeCoaching,
  RETRO_ACTUAL_MAX,
  RETRO_DIFFICULTY_MAX,
  RETRO_LINK_MAX,
  saveRetrospective,
  validateRetrospective,
} from '@/api/experiments'
import { useAiJob } from '@/composables/useAiJob'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import RetryIntentInput from '@/components/experiment/RetryIntentInput.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-15 회고 작성. 진행 중인 실험에서 "저장하고 완료하기"를 누르면 PUT /experiments/{id}/retrospective 로
// 회고를 저장하고(서버가 실험을 완료로 바꾸고 재분석을 요청한다), 이어서 AI 회고 코칭(POST /ai-jobs, feature=RETRO)을 요청한다.
// AI 가 실패하거나 시간이 초과돼도 회고는 이미 저장된 상태라서 "다시 시도"만 보여 준다.
// 진행 중이 아닌 실험으로 들어오면 S-14 로 보낸다. 방금 이 화면에서 저장한 경우만 완료 상태로 남아 코칭을 보여 준다.
const route = useRoute()
const router = useRouter()
const ai = useAiJob()

const id = computed(() => String(route.params.id))
const experiment = ref(null)
const loading = ref(false)
const error = ref(null)

const form = reactive({ actual: '', outputLink: '', difficulty: '', retryIntent: null })
const fieldErrors = ref({})
const formError = ref('')
const requestId = ref(null)
const saving = ref(false)
const saved = ref(false) // 이 화면에서 회고 저장에 성공했다
const conflict = ref('') // 저장하려는데 이미 진행 중이 아니라고 한 경우(409) 문구

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const data = await getExperiment(id.value)
    if (seq !== requestSeq) return
    // 진행 중이 아니면 회고를 쓸 수 없다. 상세 화면(S-14)이 상태별로 안내한다.
    if (data.status !== 'IN_PROGRESS') {
      router.replace({ name: 'ExperimentDetail', params: { id: id.value } })
      return
    }
    experiment.value = data
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    experiment.value = null
    error.value = err
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

// 다른 실험으로 바뀌면 입력·저장 결과·AI 요청을 모두 비운다. 화면과 저장 대상이 어긋나지 않게 한다.
watch(
  id,
  () => {
    if (route.name !== 'ExperimentRetro') return
    Object.assign(form, { actual: '', outputLink: '', difficulty: '', retryIntent: null })
    fieldErrors.value = {}
    formError.value = ''
    requestId.value = null
    saved.value = false
    conflict.value = ''
    experiment.value = null
    ai.cancel()
    load()
  },
  { immediate: true },
)

function clearError(field) {
  if (fieldErrors.value[field]) fieldErrors.value = { ...fieldErrors.value, [field]: '' }
}

async function onSave() {
  if (saving.value || saved.value || !experiment.value) return
  formError.value = ''
  requestId.value = null
  const problems = validateRetrospective(form)
  if (problems.length) {
    fieldErrors.value = fieldErrorMap(problems)
    formError.value = '입력한 내용을 확인해 주세요.'
    return
  }
  fieldErrors.value = {}

  saving.value = true
  const targetId = experiment.value.id
  try {
    const next = await saveRetrospective(targetId, form)
    if (String(targetId) !== id.value) return
    experiment.value = next
    saved.value = true
    requestCoaching()
  } catch (e) {
    if (String(targetId) !== id.value) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
    } else if (err.status === 404) {
      experiment.value = null
      error.value = err
    } else if (err.status === 409) {
      // 앞선 저장이 서버에는 들어갔는데 응답만 끊긴 경우일 수 있다. 실험을 다시 읽어
      // 이미 완료됐고 같은 회고가 있으면 저장 성공으로 보고 코칭을 이어서 요청한다.
      const recovered = await recoverSaved(targetId)
      if (String(targetId) !== id.value) return
      if (recovered) {
        experiment.value = recovered
        saved.value = true
        requestCoaching()
      } else {
        conflict.value = err.message
      }
    } else {
      requestId.value = err.requestId
      fieldErrors.value = fieldErrorMap(err.fieldErrors)
      const loose = err.fieldErrors.filter((f) => !(f.field in form))
      formError.value =
        err.status === 400 && err.fieldErrors.length && loose.length === 0
          ? '입력한 내용을 확인해 주세요.'
          : [err.message, ...loose.map((f) => f.reason)].join(' ')
    }
  } finally {
    saving.value = false
  }
}

async function recoverSaved(targetId) {
  try {
    const current = await getExperiment(targetId)
    const retro = current?.retrospective
    // 저장된 회고가 지금 폼의 모든 값과 같을 때만 성공으로 본다. 하나라도 다르면 고친 내용이 저장되지 않은 것이다.
    const text = (v) => (v ?? '').trim()
    const same =
      retro &&
      text(retro.actual) === text(form.actual) &&
      text(retro.outputLink) === text(form.outputLink) &&
      text(retro.difficulty) === text(form.difficulty) &&
      (retro.retryIntent ?? null) === (form.retryIntent ?? null)
    return current?.status === 'COMPLETED' && same ? current : null
  } catch {
    return null
  }
}

// --- AI 회고 코칭 ---
function requestCoaching() {
  ai.start('RETRO', { experimentId: Number(id.value) })
}

const coaching = computed(() =>
  ai.status.value === 'succeeded' ? normalizeCoaching(ai.result.value, Number(id.value)) : null,
)
const aiError = computed(() =>
  ai.error.value?.status === 429
    ? {
        ...ai.error.value,
        message: 'AI 요청 한도를 넘었어요. 잠시 뒤에 다시 시도해 주세요.',
      }
    : ai.error.value,
)

const EVIDENCE_LABELS = { EXP: '경험', RETRO: '회고', CHK: '체크인' }
function evidenceLabel(evidence) {
  const base = EVIDENCE_LABELS[evidence.kind] ?? '근거'
  const number = evidence.raw.split('-')[1]
  return evidence.kind === 'RETRO' || !number ? base : `${base} ${number}`
}

const shareLink = computed(() => ({
  name: 'PostNew',
  query: { experimentId: id.value },
}))
</script>

<template>
  <div class="page">
    <nav aria-label="이동">
      <RouterLink :to="{ name: 'ExperimentDetail', params: { id } }">← 실험 상세</RouterLink>
    </nav>

    <div v-if="loading && !experiment" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      :message="error.status === 404 ? '실험을 찾을 수 없어요.' : error.message"
      :request-id="error.requestId"
    >
      <BaseButton v-if="error.status !== 404" variant="secondary" @click="load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'ExperimentList' })">
        목록으로
      </BaseButton>
    </LoadError>

    <template v-else-if="experiment">
      <header>
        <h1>회고 작성</h1>
        <p class="plan">
          <span class="plan__task">{{ experiment.task }}</span>
          <span class="plan__meta">
            {{ experiment.jobRoleName }}<template v-if="experiment.jobRoleName"> · </template
            >{{ experiment.budgetMinutes }}분
          </span>
        </p>
      </header>

      <!-- 저장 전: 입력 폼 -->
      <BaseCard v-if="!saved">
        <form class="form" novalidate @submit.prevent="onSave">
          <div v-if="conflict" class="form__error" role="alert">
            <p>{{ conflict }}</p>
            <p>
              <RouterLink :to="{ name: 'ExperimentDetail', params: { id } }">
                실험 상세에서 상태 확인하기
              </RouterLink>
            </p>
          </div>
          <div v-else-if="formError" class="form__error" role="alert">
            <p>{{ formError }}</p>
            <p v-if="requestId" class="form__request-id">문의 번호 {{ requestId }}</p>
          </div>

          <BaseTextarea
            v-model="form.actual"
            label="실제로 한 일"
            required
            rows="5"
            :maxlength="RETRO_ACTUAL_MAX"
            :error="fieldErrors.actual"
            :disabled="saving"
            @input="clearError('actual')"
          />
          <BaseInput
            v-model="form.outputLink"
            label="결과물 링크 (선택)"
            type="url"
            inputmode="url"
            placeholder="https://"
            :maxlength="RETRO_LINK_MAX"
            :error="fieldErrors.outputLink"
            :disabled="saving"
            @input="clearError('outputLink')"
          />
          <BaseTextarea
            v-model="form.difficulty"
            label="어려웠던 점 (선택)"
            rows="3"
            :maxlength="RETRO_DIFFICULTY_MAX"
            :error="fieldErrors.difficulty"
            :disabled="saving"
            @input="clearError('difficulty')"
          />
          <RetryIntentInput
            v-model="form.retryIntent"
            :error="fieldErrors.retryIntent"
            :disabled="saving"
          />

          <div class="form__actions">
            <BaseButton
              variant="secondary"
              :disabled="saving"
              @click="router.push({ name: 'ExperimentDetail', params: { id } })"
            >
              취소
            </BaseButton>
            <BaseButton type="submit" :loading="saving" :disabled="!!conflict">
              저장하고 완료하기
            </BaseButton>
          </div>
        </form>
      </BaseCard>

      <!-- 저장 후: 완료 안내 + AI 코칭 -->
      <template v-else>
        <p class="done" role="status">회고를 저장했어요. 실험이 완료됐어요.</p>

        <BaseCard title="AI 회고 코칭">
          <AiStatus :status="ai.status.value" :error="aiError" @retry="ai.retry()">
            회고는 이미 저장됐어요. 코칭만 다시 시도해 볼 수 있어요.
          </AiStatus>

          <div v-if="coaching" class="coach">
            <p v-if="coaching.summary" class="coach__summary">{{ coaching.summary }}</p>

            <section v-if="coaching.claims.length" aria-labelledby="coach-claims">
              <h3 id="coach-claims" class="coach__heading">전후로 달라진 근거</h3>
              <ul class="coach__list">
                <li v-for="claim in coaching.claims" :key="claim.key">
                  <p>{{ claim.text }}</p>
                  <ul v-if="claim.evidences.length" class="coach__evidences">
                    <li v-for="evidence in claim.evidences" :key="evidence.raw">
                      <RouterLink
                        v-if="evidence.experienceId"
                        class="chip"
                        :to="{ name: 'ExperienceDetail', params: { id: evidence.experienceId } }"
                      >
                        {{ evidenceLabel(evidence) }}
                      </RouterLink>
                      <RouterLink
                        v-else-if="evidence.experimentId"
                        class="chip"
                        :to="{ name: 'ExperimentDetail', params: { id: evidence.experimentId } }"
                      >
                        {{ evidenceLabel(evidence) }}
                      </RouterLink>
                      <span v-else class="chip chip--plain">{{ evidenceLabel(evidence) }}</span>
                    </li>
                  </ul>
                </li>
              </ul>
            </section>

            <section v-if="coaching.nextActions.length" aria-labelledby="coach-next">
              <h3 id="coach-next" class="coach__heading">다음 행동</h3>
              <ol class="coach__list coach__list--numbered">
                <li v-for="(action, index) in coaching.nextActions" :key="index">
                  {{ action }}
                </li>
              </ol>
            </section>
          </div>
        </BaseCard>

        <div class="after">
          <BaseButton
            variant="secondary"
            @click="router.push({ name: 'ExperimentDetail', params: { id } })"
          >
            실험으로 돌아가기
          </BaseButton>
          <BaseButton variant="secondary" @click="router.push(shareLink)">후기 공유하기</BaseButton>
          <BaseButton @click="router.push({ name: 'ExperimentCompare', params: { id } })">
            전후 비교 보기
          </BaseButton>
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 720px;
  width: 100%;
  margin-inline: auto;
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-10);
}

.plan {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin-top: var(--space-2);
}

.plan__task {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.plan__meta {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.form__error {
  padding: var(--space-3);
  background: var(--color-danger-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

.form__request-id {
  font-size: var(--font-size-xs);
}

.form__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-2);
}

.done {
  padding: var(--space-3) var(--space-4);
  background: var(--color-success-50);
  border-radius: var(--radius-md);
  color: var(--color-success-600);
}

.coach {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin-top: var(--space-4);
}

.coach__summary {
  overflow-wrap: anywhere;
}

.coach__heading {
  margin-bottom: var(--space-2);
  font-size: var(--font-size-md);
}

.coach__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-wrap: anywhere;
}

.coach__list--numbered {
  padding-left: var(--space-5);
  list-style: decimal;
}

.coach__evidences {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin: var(--space-1) 0 0;
  padding: 0;
  list-style: none;
}

.chip {
  display: inline-block;
  padding: 2px var(--space-3);
  background: var(--color-primary-50);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  color: var(--color-primary-700);
}

.chip--plain {
  background: var(--color-neutral-100);
  color: var(--color-neutral-700);
}

.after {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}

@media (max-width: 480px) {
  .form__actions > *,
  .after > * {
    flex: 1 1 100%;
  }
}
</style>
