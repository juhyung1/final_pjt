<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { toApiError } from '@/api/http'
import { getLatestAnalysis, holdReasonText, statusOf } from '@/api/analyses'
import { listExperiments } from '@/api/experiments'
import { useAuthStore } from '@/stores/auth'
import RoleCardPreview from '@/components/analysis/RoleCardPreview.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-28 역할 희망 카드 (JL17, A안). 저장 없이 최신 분석과 완료한 실험으로 카드를 그리고, 브라우저 인쇄·캡처로 공유한다.
// 새 API가 없다: GET /analyses/latest, GET /experiments?status=COMPLETED, 닉네임은 로그인 정보를 쓴다.
// 주소 쿼리: jobRoleId(미리 고를 직무), experimentId(미리 고를 실험). 둘 다 없어도 된다.
const MAX_ROLES = 2
const route = useRoute()
const auth = useAuthStore()

const analysis = ref(null)
const experiments = ref([]) // 완료한 실험(회고 있는 것)
const loading = ref(false)
const loaded = ref(false)
const error = ref(null) // 분석을 못 불러온 오류. 화면 전체를 대신한다
const experimentsError = ref(null) // 실험만 못 불러온 오류. 실험 없이 카드는 만들 수 있다
const selectedIds = ref([])
// 실험 고르기: 'auto'(고른 직무의 최근 완료 실험) | null(실험 없이) | 실험 id
const experimentChoice = ref('auto')
const showNickname = ref(false) // 기본 숨김. 체크하면 카드에 닉네임을 쓴다

function positiveInt(value) {
  return typeof value === 'string' && /^\d+$/.test(value) && Number(value) > 0
    ? Number(value)
    : null
}
const queryRoleId = computed(() => positiveInt(route.query.jobRoleId))
const queryExperimentId = computed(() => positiveInt(route.query.experimentId))

const isCurrent = computed(() => analysis.value?.status === 'CURRENT')
const statusView = computed(() => (analysis.value ? statusOf(analysis.value.status) : null))

// 두 축이 모두 미확인인 직무는 카드에 쓸 값이 없어 고를 수 없다.
const roleOptions = computed(() =>
  (analysis.value?.scores ?? []).map((score) => ({
    ...score,
    selectable: score.experienceScore !== null || score.preferenceScore !== null,
  })),
)
const hasSelectable = computed(() => roleOptions.value.some((r) => r.selectable))
// 고른 순서가 아니라 분석의 직무 순서로 둔다. 먼저 고른 직무가 앞에 와서 우열처럼 읽히지 않게 한다.
const selectedRoles = computed(() =>
  roleOptions.value.filter((r) => r.selectable && selectedIds.value.includes(r.jobRoleId)),
)

// 완료일은 회고를 저장한 날짜다. 같은 날 여러 건이면 시각까지 비교해야 하므로
// 정렬은 회고 저장 시각 전체로 하고, 날짜 자르기는 보여 줄 때만 한다.
const completedExperiments = computed(() =>
  experiments.value
    .map((e) => {
      const completedAt = e.retrospective?.createdAt ?? ''
      return { ...e, completedAt, completedDate: completedAt.slice(0, 10) }
    })
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt) || b.id - a.id),
)
const experimentOptions = computed(() =>
  completedExperiments.value.filter((e) => selectedIds.value.includes(e.jobRoleId)),
)
const chosenExperiment = computed(() => {
  const options = experimentOptions.value
  if (experimentChoice.value === null) return null
  if (experimentChoice.value !== 'auto') {
    const picked = options.find((e) => e.id === experimentChoice.value)
    if (picked) return picked
  }
  return options[0] ?? null
})

const cardExperiment = computed(() =>
  chosenExperiment.value
    ? {
        task: chosenExperiment.value.task,
        budgetMinutes: chosenExperiment.value.budgetMinutes,
        completedDate: chosenExperiment.value.completedDate,
      }
    : null,
)
const cardNickname = computed(() => (showNickname.value ? (auth.user?.nickname ?? '') : ''))
const canPrint = computed(() => isCurrent.value && selectedRoles.value.length > 0)

function toggleRole(id, checked) {
  if (checked) {
    if (selectedIds.value.length < MAX_ROLES && !selectedIds.value.includes(id)) {
      selectedIds.value = [...selectedIds.value, id]
    }
  } else {
    selectedIds.value = selectedIds.value.filter((x) => x !== id)
  }
}

function pickExperiment(value) {
  experimentChoice.value = value
}

// 주소로 받은 직무·실험을 미리 고른다. 없거나 고를 수 없으면 값이 있는 첫 직무를 고른다.
function applyDefaults() {
  const options = roleOptions.value.filter((r) => r.selectable)
  const wanted = []
  if (queryRoleId.value && options.some((r) => r.jobRoleId === queryRoleId.value)) {
    wanted.push(queryRoleId.value)
  } else if (queryExperimentId.value) {
    const exp = experiments.value.find((e) => e.id === queryExperimentId.value)
    if (exp && options.some((r) => r.jobRoleId === exp.jobRoleId)) wanted.push(exp.jobRoleId)
  }
  if (wanted.length === 0 && options.length > 0) wanted.push(options[0].jobRoleId)
  selectedIds.value = wanted
  const exp = experiments.value.find((e) => e.id === queryExperimentId.value)
  experimentChoice.value = exp && wanted.includes(exp.jobRoleId) ? exp.id : 'auto'
}

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  experimentsError.value = null
  try {
    const [analysisResult, experimentResult] = await Promise.allSettled([
      getLatestAnalysis(),
      listExperiments({ status: 'COMPLETED', page: 0, size: 50 }),
    ])
    if (seq !== requestSeq) return
    if (analysisResult.status === 'rejected') throw analysisResult.reason
    analysis.value = analysisResult.value
    if (experimentResult.status === 'fulfilled') {
      experiments.value = experimentResult.value.content
    } else {
      experiments.value = []
      experimentsError.value = toApiError(experimentResult.reason)
    }
    applyDefaults()
  } catch (e) {
    if (seq !== requestSeq) return
    analysis.value = null
    error.value = toApiError(e)
  } finally {
    if (seq === requestSeq) {
      loading.value = false
      loaded.value = true
    }
  }
}

// 인쇄할 때 화면 위 메뉴를 숨기려고 본문에 표시를 단다(아래 전역 스타일). 이 화면을 떠나면 뗀다.
onMounted(() => {
  document.body.classList.add('role-card-print')
  load()
})
onBeforeUnmount(() => document.body.classList.remove('role-card-print'))

// 같은 화면에서 주소 쿼리만 바뀌어도 기본 선택을 다시 맞춘다.
watch([queryRoleId, queryExperimentId], () => {
  if (loaded.value && analysis.value) applyDefaults()
})

function printCard() {
  window.print()
}
</script>

<template>
  <div class="page">
    <header class="page__head no-print">
      <div>
        <h1>역할 희망 카드</h1>
        <p class="page__lead">
          직무 1~2개와 해 본 실험 1건을 한 장으로 모아 멘토·팀원에게 보여 줄 수 있어요.
        </p>
      </div>
      <p v-if="analysis" class="page__meta">
        <span>
          기준
          <time :datetime="analysis.periodStart">{{ analysis.periodStart }}</time>
          ~
          <time :datetime="analysis.periodEnd">{{ analysis.periodEnd }}</time>
        </span>
        <span class="status" :class="`status--${statusView.tone}`">{{ statusView.label }}</span>
      </p>
    </header>

    <div v-if="loading && !loaded" class="page__center no-print"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      class="no-print"
      :message="error.message"
      :request-id="error.requestId"
    >
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <!-- 분석 없음 -->
    <BaseCard v-else-if="!analysis" class="no-print">
      <BaseEmpty message="분석을 먼저 해 보세요. 분석한 점수로 카드를 만들어 드려요.">
        <RouterLink :to="{ name: 'Analysis' }">직무 분석으로 가기</RouterLink>
      </BaseEmpty>
    </BaseCard>

    <!-- 오래됨·근거 삭제: 카드를 만들지 않고 다시 분석하도록 안내한다 -->
    <BaseCard v-else-if="!isCurrent" class="no-print">
      <BaseEmpty
        :message="
          analysis.status === 'INVALIDATED'
            ? '근거로 쓴 기록이 지워져서 이 분석으로는 카드를 만들 수 없어요. 다시 분석해 주세요.'
            : '기록이 바뀌었어요. 다시 분석해 주세요.'
        "
      >
        <RouterLink :to="{ name: 'Analysis' }">직무 분석에서 다시 분석하기</RouterLink>
      </BaseEmpty>
    </BaseCard>

    <!-- 고를 수 있는 직무가 없음: 경험 2건·체크인 2일 미만 -->
    <BaseCard v-else-if="!hasSelectable" class="no-print">
      <BaseEmpty
        message="카드에 쓸 점수가 아직 없어요. 해본 정도는 경험이 2건 이상, 다시 하고 싶은 정도는 체크인이 2일 이상 쌓이면 보여 드려요."
      >
        <RouterLink :to="{ name: 'Analysis' }">직무 분석 보기</RouterLink>
      </BaseEmpty>
    </BaseCard>

    <template v-else>
      <BaseCard title="카드에 넣을 것" class="no-print">
        <form class="picker" @submit.prevent>
          <fieldset class="picker__group">
            <legend class="picker__legend">직무 (1~2개)</legend>
            <ul class="picker__list">
              <li v-for="role in roleOptions" :key="role.jobRoleId" class="picker__item">
                <label
                  class="picker__label"
                  :class="{ 'picker__label--off': !role.selectable }"
                >
                  <input
                    type="checkbox"
                    :checked="selectedIds.includes(role.jobRoleId)"
                    :disabled="
                      !role.selectable ||
                      (!selectedIds.includes(role.jobRoleId) && selectedIds.length >= MAX_ROLES)
                    "
                    @change="toggleRole(role.jobRoleId, $event.target.checked)"
                  />
                  <span>{{ role.jobRoleName }}</span>
                </label>
                <p v-if="!role.selectable" class="picker__hint">
                  {{ holdReasonText(role.holdReason) || '아직 보여 줄 점수가 없어요.' }}
                </p>
              </li>
            </ul>
            <p class="picker__hint">
              최대 {{ MAX_ROLES }}개까지 고를 수 있어요. 두 직무는 나란히 보이고 순위는 매기지
              않아요.
            </p>
          </fieldset>

          <fieldset class="picker__group">
            <legend class="picker__legend">해 본 실험 (선택)</legend>
            <p v-if="experimentsError" class="picker__error" role="alert">
              {{ experimentsError.message }}
              <BaseButton size="sm" variant="secondary" @click="load">다시 시도</BaseButton>
            </p>
            <ul v-else class="picker__list">
              <li class="picker__item">
                <label class="picker__label">
                  <input
                    type="radio"
                    name="experiment"
                    :checked="chosenExperiment === null"
                    @change="pickExperiment(null)"
                  />
                  <span>실험 없이</span>
                </label>
              </li>
              <li v-for="exp in experimentOptions" :key="exp.id" class="picker__item">
                <label class="picker__label">
                  <input
                    type="radio"
                    name="experiment"
                    :checked="chosenExperiment?.id === exp.id"
                    @change="pickExperiment(exp.id)"
                  />
                  <span>
                    {{ exp.task }}
                    <span class="picker__sub">
                      {{ exp.jobRoleName }} · {{ exp.budgetMinutes }}분
                      <template v-if="exp.completedDate">· {{ exp.completedDate }}</template>
                    </span>
                  </span>
                </label>
              </li>
            </ul>
            <p v-if="!experimentsError && experimentOptions.length === 0" class="picker__hint">
              고른 직무에서 완료한 실험이 없어요.
              <RouterLink :to="{ name: 'ExperimentProposal' }">실험하러 가기</RouterLink>
            </p>
            <p v-else-if="!experimentsError" class="picker__hint">
              실험 이름·시간·완료 날짜만 카드에 들어가요. 회고 내용과 링크는 넣지 않아요.
            </p>
          </fieldset>

          <div class="picker__group">
            <label class="picker__label">
              <input v-model="showNickname" type="checkbox" />
              <span>카드에 내 닉네임 보이기</span>
            </label>
            <p class="picker__hint">기본은 숨김이에요. 실명·아이디는 어떤 경우에도 넣지 않아요.</p>
          </div>
        </form>
      </BaseCard>

      <RoleCardPreview
        v-if="selectedRoles.length > 0"
        class="print-area"
        :roles="selectedRoles"
        :experiment="cardExperiment"
        :period-start="analysis.periodStart"
        :period-end="analysis.periodEnd"
        :nickname="cardNickname"
      />
      <p v-else class="picker__hint no-print" role="status">직무를 하나 이상 골라 주세요.</p>

      <div class="actions no-print">
        <BaseButton :disabled="!canPrint" @click="printCard">인쇄하기</BaseButton>
        <p class="picker__hint">
          인쇄 창에서 PDF로 저장하거나 화면을 캡처해 공유할 수 있어요. 카드는 저장되지 않아요.
        </p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
  max-width: 48rem;
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-10);
}

.page__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.page__lead {
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.status {
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
}

.status--success {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.status--warning {
  background: var(--color-warning-50);
  color: var(--color-warning-600);
}

.status--danger {
  background: var(--color-danger-50);
  color: var(--color-danger-600);
}

.picker {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.picker__group {
  min-width: 0;
  padding: 0;
  border: 0;
}

.picker__legend {
  padding: 0;
  margin-bottom: var(--space-2);
  font-weight: var(--font-weight-medium);
}

.picker__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.picker__label {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  min-height: var(--control-height);
  padding-block: var(--space-1);
}

.picker__label--off {
  color: var(--color-text-muted);
}

.picker__label input {
  flex: none;
  margin-top: 4px;
}

.picker__sub {
  display: block;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.picker__hint {
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.picker__error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-danger-50);
  color: var(--color-danger-600);
  font-size: var(--font-size-sm);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

/* 인쇄: 컨트롤은 숨기고 카드만 남긴다. 화면 위 메뉴(GNB)는 아래 전역 스타일이 숨긴다. */
@media print {
  .no-print {
    display: none !important;
  }

  .page {
    max-width: none;
  }
}
</style>

<style>
@media print {
  body.role-card-print .header,
  body.role-card-print .skip-link {
    display: none !important;
  }
}
</style>
