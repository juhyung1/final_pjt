<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  charCount,
  coverErrorMessage,
  draftAnswerText,
  emptyQuestion,
  FEATURES,
  MAX_LIMIT,
  MAX_QUESTION_CHARS,
  MAX_QUESTIONS,
  MAX_TEXT_CHARS,
  MIN_LIMIT,
  normalizeCoverDraft,
  normalizeCoverReview,
  questionsFromDraft,
  requestKey,
  toRequestQuestions,
  usedRequirements,
  validateQuestions,
} from '@/api/coverLetter'
import { getPosting, requirementTypeLabel } from '@/api/postings'
import { useAiJob } from '@/composables/useAiJob'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-35 공고 맞춤 자소서. 초안 탭(C1)은 문항과 글자 수 제한으로 초안을, 첨삭 탭(C2)은 내가 쓴 글로 빠진 요구·근거 없는 주장·고칠 점을 받는다.
// 결과는 서버(ai_job)에만 남고, 내가 고친 글은 저장하지 않는다(복사해서 쓴다). 같은 입력이면 서버가 이전 결과를 다시 보여 준다.
// 요청 한 번이 하루 AI 한도를 쓰므로 버튼을 눌렀을 때만 요청한다.
const route = useRoute()
const router = useRouter()

const postingId = computed(() => String(route.params.id))
const posting = ref(null)
const loading = ref(false)
const loadError = ref(null)

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  loadError.value = null
  try {
    const data = await getPosting(postingId.value)
    if (seq === requestSeq) posting.value = data
  } catch (e) {
    if (seq !== requestSeq) return
    posting.value = null
    loadError.value = toApiError(e)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}
watch(
  postingId,
  () => {
    if (route.name === 'CoverLetter') load()
  },
  { immediate: true },
)

const hasRequirements = computed(() => (posting.value?.requirements?.length ?? 0) > 0)

// --- 탭 ---
const tab = computed(() => (route.query.tab === 'review' ? 'review' : 'draft'))
const isReview = computed(() => tab.value === 'review')
function selectTab(name) {
  router.replace({ query: { ...route.query, tab: name === 'review' ? 'review' : undefined } })
}

// --- 입력: 문항·글자 수 제한은 두 탭이 같이 쓰고, 첨삭할 글(text)은 첨삭 탭만 쓴다 ---
const questions = reactive([emptyQuestion()])
const formError = ref('')

function addQuestion() {
  if (questions.length < MAX_QUESTIONS) questions.push(emptyQuestion())
}
function removeQuestion(i) {
  if (questions.length > 1) questions.splice(i, 1)
}

const draftJob = useAiJob()
const reviewJob = useAiJob()
const job = computed(() => (isReview.value ? reviewJob : draftJob))
const busy = computed(() => ['pending', 'running'].includes(job.value.status.value))

watch(postingId, () => {
  draftJob.cancel()
  reviewJob.cancel()
})

function submit(fresh = false) {
  formError.value = validateQuestions(questions, isReview.value)
  if (formError.value) return
  const body = toRequestQuestions(questions, isReview.value)
  const feature = isReview.value ? FEATURES.review : FEATURES.draft
  // 같은 입력이면 같은 키라 서버가 이전 결과를 돌려준다. "다시 만들기"만 새 키로 한도를 쓴다.
  job.value.start(
    feature,
    { postingId: Number(postingId.value), questions: body },
    { idempotencyKey: requestKey(feature, postingId.value, body, fresh ? String(Date.now()) : '') },
  )
}

// 평가용 공고·요구 없음·경험 없음은 다시 시도해도 같아서 안내만 보인다. 나머지는 AiStatus 의 다시 시도를 쓴다.
const BLOCKING_CODES = ['EVAL_POSTING_LOCKED', 'POSTING_REQUIREMENTS_EMPTY', 'COVER_EXPERIENCE_EMPTY']
const blocking = computed(() => {
  const err = job.value.error.value
  return job.value.status.value === 'failed' && err && BLOCKING_CODES.includes(err.code)
    ? coverErrorMessage(err)
    : ''
})
const statusError = computed(() => {
  const err = job.value.error.value
  return err ? { ...err, message: coverErrorMessage(err) } : null
})

const draft = computed(() =>
  draftJob.status.value === 'succeeded' ? normalizeCoverDraft(draftJob.result.value) : null,
)
const review = computed(() =>
  reviewJob.status.value === 'succeeded' ? normalizeCoverReview(reviewJob.result.value) : null,
)
const draftRequirements = computed(() => (draft.value ? usedRequirements(draft.value) : []))

// --- 복사·옮기기 ---
const copied = ref(-1)
let copyTimer = null
async function copyAnswer(answer, i) {
  clearTimeout(copyTimer)
  try {
    await navigator.clipboard.writeText(draftAnswerText(answer))
    copied.value = i
  } catch {
    copied.value = -2 // 클립보드를 못 쓰는 환경: 아래 글을 직접 골라 복사하게 안내한다
  }
  copyTimer = setTimeout(() => (copied.value = -1), 4000)
}
onBeforeUnmount(() => clearTimeout(copyTimer))

// 만든 초안을 첨삭 탭으로 옮긴다. 빈 문항을 빼고 생성했으므로 입력 칸 순서가 아니라
// 답변에 담긴 문항·글자 수·글을 한 묶음으로 바꿔 넣는다(빈 1번에 2번 답이 들어가지 않게).
function moveToReview() {
  if (!draft.value) return
  questions.splice(0, questions.length, ...questionsFromDraft(draft.value))
  selectTab('review')
}
</script>

<template>
  <div class="page">
    <nav aria-label="이동">
      <RouterLink :to="{ name: 'PostingDetail', params: { id: postingId } }">← 공고로 돌아가기</RouterLink>
    </nav>

    <div v-if="loading && !posting" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="loadError"
      :message="loadError.status === 404 ? '공고를 찾을 수 없어요.' : loadError.message"
      :request-id="loadError.requestId"
    >
      <BaseButton v-if="loadError.status !== 404" variant="secondary" @click="load">다시 시도</BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'PostingList' })">공고 검색으로</BaseButton>
    </LoadError>

    <template v-else-if="posting">
      <header class="head">
        <p class="head__company">{{ posting.company }}</p>
        <h1 class="head__title">{{ posting.title }} 자소서</h1>
        <p class="head__desc">
          이 공고의 요구 역량과 내 경험 기록으로 자소서 초안을 만들거나, 내가 쓴 글을 첨삭받아요. 다른 사람의 자소서는
          쓰지 않고, 내 경험에 없는 사실은 만들지 않아요.
        </p>
      </header>

      <p v-if="!hasRequirements" class="notice" role="status">
        요구 역량을 검수하고 있는 공고라 아직 쓸 수 없어요.
      </p>

      <div class="tabs" role="tablist" aria-label="자소서 도우미">
        <button
          id="tab-draft"
          class="tab"
          :class="{ 'tab--on': !isReview }"
          type="button"
          role="tab"
          :aria-selected="!isReview"
          aria-controls="panel"
          @click="selectTab('draft')"
        >
          초안 만들기
        </button>
        <button
          id="tab-review"
          class="tab"
          :class="{ 'tab--on': isReview }"
          type="button"
          role="tab"
          :aria-selected="isReview"
          aria-controls="panel"
          @click="selectTab('review')"
        >
          내 글 첨삭
        </button>
      </div>

      <div id="panel" class="layout" role="tabpanel" :aria-labelledby="isReview ? 'tab-review' : 'tab-draft'">
        <BaseCard :title="isReview ? '첨삭받을 글' : '문항과 글자 수'">
          <form class="form" novalidate @submit.prevent="submit()">
            <fieldset v-for="(q, i) in questions" :key="i" class="q">
              <legend class="q__legend">
                문항 {{ i + 1 }}
                <BaseButton
                  v-if="questions.length > 1"
                  size="sm"
                  variant="ghost"
                  :disabled="busy"
                  @click="removeQuestion(i)"
                >
                  지우기
                </BaseButton>
              </legend>
              <BaseInput
                v-model="q.question"
                label="문항"
                :maxlength="MAX_QUESTION_CHARS"
                placeholder="예: 지원 동기와 직무 경험을 쓰세요"
                :disabled="busy"
              />
              <BaseInput
                v-model.number="q.limit"
                label="글자 수 제한(공백 포함)"
                type="number"
                :min="MIN_LIMIT"
                :max="MAX_LIMIT"
                :hint="`${MIN_LIMIT}~${MAX_LIMIT}자`"
                :disabled="busy"
              />
              <template v-if="isReview">
                <BaseTextarea
                  v-model="q.text"
                  label="내가 쓴 글"
                  rows="8"
                  :maxlength="MAX_TEXT_CHARS"
                  :disabled="busy"
                />
                <p class="count" :class="{ 'count--over': charCount(q.text) > q.limit }">
                  {{ charCount(q.text) }} / {{ q.limit || 0 }}자
                </p>
              </template>
            </fieldset>

            <div class="form__row">
              <BaseButton
                v-if="questions.length < MAX_QUESTIONS"
                variant="secondary"
                :disabled="busy"
                @click="addQuestion"
              >
                문항 더하기
              </BaseButton>
              <BaseButton type="submit" :disabled="busy || !hasRequirements" :loading="busy">
                {{ isReview ? '첨삭받기' : '초안 만들기' }}
              </BaseButton>
            </div>
            <p v-if="formError" class="form__error" role="alert">{{ formError }}</p>
            <p class="hint">
              문항은 최대 {{ MAX_QUESTIONS }}개예요. 요청 한 번이 하루 AI 한도를 써요. 같은 입력을 다시 보내면 이전 결과를
              그대로 보여 줘요.
            </p>
          </form>
        </BaseCard>

        <div class="result-col">
          <p v-if="blocking" class="notice" role="alert">
            {{ blocking }}
            <RouterLink v-if="job.error.value?.code === 'COVER_EXPERIENCE_EMPTY'" :to="{ name: 'ExperienceNew' }">
              경험 기록하기
            </RouterLink>
          </p>
          <AiStatus v-else :status="job.status.value" :error="statusError" @retry="job.retry()">
            자소서 도우미가 안 돼도 공고와 내 경험 기록은 그대로 볼 수 있어요.
          </AiStatus>

          <!-- 초안 -->
          <template v-if="!isReview && draft">
            <BaseCard v-for="(a, i) in draft.answers" :key="a.no" :title="`문항 ${a.no}`">
              <div class="answer">
                <p class="answer__question">{{ a.question }}</p>
                <p class="count" :class="{ 'count--over': a.overBy > 0 }">
                  {{ a.charCount }} / {{ a.limit }}자
                  <span v-if="a.overBy > 0"> · 한도보다 {{ a.overBy }}자 많아요. 줄여서 쓰세요.</span>
                </p>
                <div
                  v-for="(p, j) in a.paragraphs"
                  :key="j"
                  class="para"
                  :class="{ 'para--ungrounded': !p.grounded }"
                >
                  <p class="para__text">{{ p.text }}</p>
                  <p v-if="p.grounded" class="refs">
                    근거 경험:
                    <RouterLink
                      v-for="e in p.experiences"
                      :key="e.id"
                      class="chip chip--link"
                      :to="{ name: 'ExperienceDetail', params: { id: e.id } }"
                    >
                      {{ e.name }}
                    </RouterLink>
                  </p>
                  <p v-else class="refs refs--warn">
                    경험 근거가 없는 문단이에요. 사실을 주장하는 내용이 들어가지 않았는지 확인하고, 내 경험으로 고쳐 쓰세요.
                  </p>
                  <p v-if="p.requirements.length" class="refs">
                    답하는 공고 요구:
                    <span v-for="r in p.requirements" :key="r.id" class="chip">{{ r.name }}</span>
                  </p>
                </div>
                <div class="answer__actions">
                  <BaseButton size="sm" variant="secondary" @click="copyAnswer(a, i)">복사</BaseButton>
                  <span v-if="copied === i" class="refs" role="status">복사했어요.</span>
                  <span v-else-if="copied === -2" class="refs" role="status">
                    복사하지 못했어요. 글을 직접 골라 복사해 주세요.
                  </span>
                </div>
              </div>
            </BaseCard>

            <BaseCard v-if="draftRequirements.length" title="초안이 다룬 공고 요구">
              <p class="refs">
                <span v-for="r in draftRequirements" :key="r.id" class="chip">{{ r.name }}</span>
              </p>
            </BaseCard>

            <p class="hint">
              AI가 쓴 초안이에요. 근거로 보인 경험과 공고 요구는 서버가 확인했고, 입력에 없는 숫자는 쓰지 않도록 걸렀어요. 그래도
              내 경험과 맞는지 직접 확인하고 고쳐 쓰세요. 고친 글은 저장되지 않아요.
            </p>
            <div class="answer__actions">
              <BaseButton variant="secondary" @click="moveToReview">이 초안 첨삭받기</BaseButton>
              <BaseButton variant="secondary" :disabled="busy" @click="submit(true)">다시 만들기</BaseButton>
            </div>
          </template>

          <!-- 첨삭 -->
          <template v-if="isReview && review">
            <BaseCard title="글에 나오지 않는 공고 요구">
              <p v-if="review.missing.length === 0" class="hint">
                이 공고의 요구 역량 이름이 모두 글에 나와요.
              </p>
              <ul v-else class="list">
                <li v-for="m in review.missing" :key="m.requirementId" class="item">
                  <p class="item__head">
                    <span class="item__name">{{ m.name }}</span>
                    <span class="chip">{{ requirementTypeLabel(m.requirementType) }}</span>
                    <span v-if="!m.hasExperience" class="chip chip--warn">내 경험 기록에 없는 역량</span>
                  </p>
                  <p v-if="m.sentence" class="item__text">{{ m.sentence }}</p>
                </li>
              </ul>
              <p class="hint">글에 이름이 글자 그대로 나오지 않으면 빠진 것으로 봐요. 다른 말로 풀어 썼다면 무시해도 돼요.</p>
            </BaseCard>

            <BaseCard v-for="a in review.answers" :key="a.no" :title="`문항 ${a.no}`">
              <div class="answer">
                <p class="answer__question">{{ a.question }}</p>
                <p class="count" :class="{ 'count--over': a.overBy > 0 }">
                  {{ a.charCount }} / {{ a.limit }}자
                  <span v-if="a.overBy > 0"> · 한도보다 {{ a.overBy }}자 많아요.</span>
                </p>

                <h3 class="sub">근거가 없어 보이는 주장</h3>
                <p v-if="a.claims.length === 0" class="hint">근거가 없어 보이는 주장을 찾지 못했어요.</p>
                <ul v-else class="list">
                  <li v-for="(c, k) in a.claims" :key="k" class="item">
                    <blockquote class="quote">{{ c.quote }}</blockquote>
                    <p class="item__text">{{ c.reason }}</p>
                    <p v-if="c.experiences.length" class="refs">
                      이어 쓸 수 있는 경험:
                      <RouterLink
                        v-for="e in c.experiences"
                        :key="e.id"
                        class="chip chip--link"
                        :to="{ name: 'ExperienceDetail', params: { id: e.id } }"
                      >
                        {{ e.name }}
                      </RouterLink>
                    </p>
                    <p v-else class="refs">연결할 내 경험이 아직 없어요.</p>
                  </li>
                </ul>

                <h3 class="sub">고칠 제안</h3>
                <ul class="list">
                  <li v-for="(s, k) in a.suggestions" :key="k" class="item">
                    <p class="item__text">{{ s }}</p>
                  </li>
                </ul>
              </div>
            </BaseCard>

            <p class="hint">
              AI의 의견이에요. 인용한 문장이 내 글에 있는지는 서버가 확인했지만, "근거가 없다"는 판단은 AI가 한 거라 틀릴 수 있어요.
            </p>
            <div class="answer__actions">
              <BaseButton variant="secondary" :disabled="busy" @click="submit(true)">다시 첨삭받기</BaseButton>
            </div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 1040px;
  width: 100%;
  margin-inline: auto;
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-10);
}

.head__company,
.head__desc,
.hint {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.head__title {
  overflow-wrap: anywhere;
}

.tabs {
  display: flex;
  gap: var(--space-1);
  border-bottom: 1px solid var(--color-border);
}

.tab {
  min-height: 40px;
  padding: var(--space-2) var(--space-4);
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.tab--on {
  border-bottom-color: var(--color-primary-600);
  color: var(--color-primary-700);
}

/* 입력과 결과: 넓은 화면은 2열, 900px 이하는 1열(모바일 1열) */
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: var(--space-4);
  align-items: start;
}

.result-col,
.form,
.answer {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
}

.q {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.q__legend {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding-inline: var(--space-1);
  font-weight: var(--font-weight-medium);
}

.form__row,
.answer__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.form__error {
  color: var(--color-danger-600);
  font-size: var(--font-size-sm);
}

.notice {
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-neutral-100);
  font-size: var(--font-size-sm);
}

.count {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.count--over {
  color: var(--color-danger-600);
  font-weight: var(--font-weight-medium);
}

.answer__question {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.para {
  padding-left: var(--space-3);
  border-left: 3px solid var(--color-primary-100);
}

.para--ungrounded {
  border-left-color: var(--color-warning-600);
}

.para__text {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.refs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-2);
  margin-top: var(--space-1);
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.refs--warn {
  color: var(--color-neutral-700);
}

.chip {
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-neutral-100);
  font-size: var(--font-size-xs);
  color: var(--color-neutral-700);
  overflow-wrap: anywhere;
}

.chip--link {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.chip--warn {
  background: var(--color-warning-50);
}

.sub {
  font-size: var(--font-size-md);
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.item__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.item__name {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.item__text {
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-neutral-700);
  overflow-wrap: anywhere;
}

.quote {
  margin: 0;
  padding-left: var(--space-3);
  border-left: 3px solid var(--color-border);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

@media (max-width: 900px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
