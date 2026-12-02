<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  evidenceTypeLabel,
  getEvidence,
  holdQuestion,
  holdReasonText,
  scoreText,
} from '@/api/analyses'
import { levelLabel, reasonLabel } from '@/api/experiences'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import QuadrantBadge from './QuadrantBadge.vue'

// S-11 근거 상세 패널. 한 직무의 점수가 어떤 기록에서 나왔는지 보여 준다.
// 900px 이상에서는 S-10 오른쪽 칸, 그보다 좁으면 아래에서 올라오는 전체 화면 시트다(화면 설계서 S-11 배치).
const props = defineProps({
  analysisId: { type: Number, required: true },
  role: { type: Object, required: true }, // 분석의 직무별 점수 한 줄 (api/analyses.js normalizeScore)
  periodStart: { type: String, default: '' },
  periodEnd: { type: String, default: '' },
})

const emit = defineEmits(['close'])

const router = useRouter()
const titleId = useId()
const panelRef = ref(null)
const titleRef = ref(null)

const items = ref([])
const nextQuestions = ref([])
const loading = ref(false)
const error = ref(null)

const holdText = computed(() => holdReasonText(props.role.holdReason))
// 근거 API 가 다음 질문을 주면 그것을, 없으면 보류 이유에 맞춘 기본 질문을 보여 준다.
const questions = computed(() => {
  if (nextQuestions.value.length) return nextQuestions.value
  const fallback = holdQuestion(props.role.holdReason)
  return fallback ? [fallback] : []
})

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  // 다른 직무·분석으로 바뀌면 이전 근거를 바로 지운다. 그래야 다른 직무의 근거가 잠깐 보이지 않는다.
  items.value = []
  nextQuestions.value = []
  try {
    const data = await getEvidence(props.analysisId, props.role.jobRoleId)
    if (seq !== requestSeq) return
    items.value = data.items
    nextQuestions.value = data.nextQuestions
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    error.value = err
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(() => [props.analysisId, props.role.jobRoleId], load, { immediate: true })

// --- 시트(좁은 화면) 처리: 본문 스크롤 잠금, 포커스 가두기 ---
const media = window.matchMedia('(max-width: 899px)')
const isSheet = ref(media.matches)
const onMediaChange = (e) => {
  isSheet.value = e.matches
}
media.addEventListener('change', onMediaChange)

watch(
  isSheet,
  (sheet) => {
    document.body.style.overflow = sheet ? 'hidden' : ''
  },
  { immediate: true },
)

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

let opener = null
onMounted(async () => {
  opener = document.activeElement
  await nextTick()
  titleRef.value?.focus()
})

onBeforeUnmount(() => {
  media.removeEventListener('change', onMediaChange)
  document.body.style.overflow = ''
  if (opener?.isConnected) opener.focus()
})

function onKeydown(e) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    emit('close')
    return
  }
  if (e.key !== 'Tab' || !isSheet.value || !panelRef.value) return
  const focusable = [...panelRef.value.querySelectorAll(FOCUSABLE)]
  if (focusable.length === 0) return
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (
    e.shiftKey &&
    (document.activeElement === first || document.activeElement === titleRef.value)
  ) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

function factsOf(item) {
  return [
    item.reason && ['경위', reasonLabel(item.reason)],
    item.immersion != null && ['몰입도', `${item.immersion} / 5`],
    item.retryIntent != null && ['다시 하고 싶은 정도', `${item.retryIntent} / 5`],
  ].filter(Boolean)
}

// 근거가 이어지는 기록 화면. 경험·체크인은 S-08, 회고는 실험 상세로 보낸다. 가리킬 기록이 없으면 링크를 만들지 않는다.
function linkOf(item) {
  if (item.experienceId != null) {
    return { name: 'ExperienceDetail', params: { id: item.experienceId } }
  }
  if (item.sourceType === 'RETRO' && item.experimentId != null) {
    return { name: 'ExperimentDetail', params: { id: item.experimentId } }
  }
  return null
}
</script>

<template>
  <aside
    ref="panelRef"
    class="panel"
    :class="{ 'panel--sheet': isSheet }"
    :role="isSheet ? 'dialog' : 'complementary'"
    :aria-modal="isSheet ? 'true' : undefined"
    :aria-labelledby="titleId"
    @keydown="onKeydown"
  >
    <header class="panel__head">
      <h2 :id="titleId" ref="titleRef" class="panel__title" tabindex="-1">
        {{ role.jobRoleName }} 근거
      </h2>
      <button type="button" class="panel__close" aria-label="근거 패널 닫기" @click="emit('close')">
        ×
      </button>
    </header>

    <div class="panel__body">
      <dl class="summary">
        <div class="summary__row">
          <dt>구분</dt>
          <dd><QuadrantBadge :quadrant="role.quadrant" /></dd>
        </div>
        <div class="summary__row">
          <dt>해본 정도</dt>
          <dd :class="{ 'is-unknown': role.experienceScore === null }">
            {{ scoreText(role.experienceScore) }}
          </dd>
        </div>
        <div class="summary__row">
          <dt>다시 하고 싶은 정도</dt>
          <dd :class="{ 'is-unknown': role.preferenceScore === null }">
            {{ scoreText(role.preferenceScore) }}
          </dd>
        </div>
        <div class="summary__row">
          <dt>근거 수</dt>
          <dd>{{ role.evidenceCount }}건</dd>
        </div>
        <div v-if="periodStart" class="summary__row">
          <dt>기간</dt>
          <dd>{{ periodStart }} ~ {{ periodEnd }}</dd>
        </div>
      </dl>

      <p v-if="holdText" class="hold-note">{{ holdText }}</p>

      <section class="section" :aria-labelledby="`${titleId}-list`">
        <h3 :id="`${titleId}-list`" class="section__title">근거 목록</h3>

        <div v-if="loading" class="center"><BaseSpinner /></div>

        <LoadError
          v-else-if="error"
          :message="error.status === 404 ? '이 직무의 근거를 찾을 수 없어요.' : error.message"
          :request-id="error.requestId"
        >
          <BaseButton v-if="error.status !== 404" variant="secondary" size="sm" @click="load">
            다시 시도
          </BaseButton>
        </LoadError>

        <BaseEmpty v-else-if="items.length === 0" message="아직 근거가 없어요.">
          <BaseButton variant="secondary" @click="router.push({ name: 'ExperienceNew' })">
            기록하러 가기
          </BaseButton>
        </BaseEmpty>

        <ul v-else class="evidence-list">
          <li v-for="item in items" :key="item.key" class="evidence">
            <p class="evidence__head">
              <span class="evidence__type">{{ evidenceTypeLabel(item.sourceType) }}</span>
              <time v-if="item.doneDate" :datetime="item.doneDate">{{ item.doneDate }}</time>
            </p>
            <p v-if="item.title" class="evidence__title">{{ item.title }}</p>
            <ul v-if="item.tags.length" class="evidence__tags">
              <li v-for="tag in item.tags" :key="tag.competencyId" class="evidence__tag">
                {{ tag.name }}<span v-if="tag.level"> · {{ levelLabel(tag.level) }}</span>
              </li>
            </ul>
            <dl v-if="factsOf(item).length" class="evidence__facts">
              <div v-for="[label, value] in factsOf(item)" :key="label">
                <dt>{{ label }}</dt>
                <dd>{{ value }}</dd>
              </div>
            </dl>
            <RouterLink v-if="linkOf(item)" :to="linkOf(item)" class="evidence__link">
              기록 보기
            </RouterLink>
          </li>
        </ul>
      </section>

      <section v-if="questions.length" class="section" :aria-labelledby="`${titleId}-questions`">
        <h3 :id="`${titleId}-questions`" class="section__title">다음 질문</h3>
        <ul class="questions">
          <li v-for="question in questions" :key="question">{{ question }}</li>
        </ul>
        <RouterLink :to="{ name: 'ExperienceNew' }" class="questions__link">
          기록하러 가기
        </RouterLink>
      </section>

      <RouterLink :to="{ name: 'JobDetail', params: { id: role.jobRoleId } }" class="job-link">
        {{ role.jobRoleName }} 직무 보기
      </RouterLink>
    </div>
  </aside>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}

/* 넓은 화면: 스크롤해도 따라오는 오른쪽 칸 */
@media (min-width: 900px) {
  .panel {
    position: sticky;
    top: calc(var(--header-height) + var(--space-4));
    max-height: calc(100vh - var(--header-height) - var(--space-8));
  }
}

/* 좁은 화면: 아래에서 올라오는 전체 화면 시트 */
.panel--sheet {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  max-height: none;
  border: 0;
  border-radius: 0;
  animation: sheet-up 0.2s ease-out;
}

@keyframes sheet-up {
  from {
    transform: translateY(24px);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .panel--sheet {
    animation: none;
  }
}

.panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
  border-bottom: 1px solid var(--color-border);
}

.panel__title {
  font-size: var(--font-size-lg);
  overflow-wrap: anywhere;
}

.panel__title:focus-visible {
  outline-offset: 4px;
}

.panel__close {
  flex: none;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  font-size: var(--font-size-2xl);
  line-height: 1;
  color: var(--color-text-muted);
}

.panel__close:hover {
  background: var(--color-neutral-100);
}

.panel__body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: var(--space-5);
  padding: var(--space-5);
  overflow-y: auto;
}

.summary {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
}

.summary__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  font-size: var(--font-size-sm);
}

.summary dt {
  color: var(--color-text-muted);
}

.summary dd {
  margin: 0;
  font-weight: var(--font-weight-medium);
  text-align: right;
}

.is-unknown {
  color: var(--color-text-muted);
}

.hold-note {
  padding: var(--space-3);
  background: var(--color-warning-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-warning-600);
}

.section {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.section__title {
  font-size: var(--font-size-md);
}

.center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.evidence-list {
  display: flex;
  flex-direction: column;
}

.evidence {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3) 0;
  border-top: 1px solid var(--color-border);
}

.evidence:first-child {
  border-top: 0;
  padding-top: 0;
}

.evidence__head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.evidence__type {
  padding: 2px var(--space-2);
  background: var(--color-neutral-100);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  color: var(--color-neutral-700);
}

.evidence__title {
  overflow-wrap: anywhere;
}

.evidence__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.evidence__tag {
  padding: 2px var(--space-2);
  background: var(--color-primary-50);
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  color: var(--color-primary-700);
}

.evidence__facts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-4);
  margin: 0;
  font-size: var(--font-size-sm);
}

.evidence__facts > div {
  display: flex;
  gap: var(--space-2);
}

.evidence__facts dt {
  color: var(--color-text-muted);
}

.evidence__facts dd {
  margin: 0;
}

.evidence__link,
.questions__link,
.job-link {
  font-size: var(--font-size-sm);
}

.questions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-left: var(--space-4);
  list-style: disc;
}
</style>
