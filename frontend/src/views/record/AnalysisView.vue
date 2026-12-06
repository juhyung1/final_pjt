<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  createAnalysis,
  defaultPeriod,
  getLatestAnalysis,
  statusOf,
  validatePeriod,
} from '@/api/analyses'
import { listExperiences } from '@/api/experiences'
import BriefingCard from '@/components/analysis/BriefingCard.vue'
import EvidencePanel from '@/components/analysis/EvidencePanel.vue'
import PeriodPicker from '@/components/analysis/PeriodPicker.vue'
import QuadrantChart from '@/components/analysis/QuadrantChart.vue'
import ScoreTable from '@/components/analysis/ScoreTable.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import ShareCreateModal from '@/components/share/ShareCreateModal.vue'

// S-10 직무 분석(4분면). 최신 분석을 4분면·표로 보여 주고, 직무를 고르면 S-11 근거 패널을 연다.
// 보기(?view=table)와 열린 근거 패널(?role=직무id)은 주소의 쿼리에 둔다.
// 그래서 새로고침이나 S-08 에서 뒤로 돌아와도 보던 화면이 그대로 나온다.
const route = useRoute()
const router = useRouter()

const analysis = ref(null)
const loading = ref(false)
const loaded = ref(false)
const error = ref(null)
const hasRecords = ref(null) // 분석이 없을 때만 확인한다. 모르면 null

const running = ref(false)
const runError = ref(null)
// 분석 요청이 응답 없이 끊겼을 때 같은 키로 다시 보내려고 기억한다. 서버가 이미 받았어도 분석이 둘이 되지 않는다.
let pendingRun = null // { periodStart, periodEnd, key }

// 분석할 기간. 기본은 오늘까지 최근 14일이고, 화면에서 7·14·30일이나 직접 지정으로 바꿀 수 있다.
const selectedPeriod = ref(defaultPeriod())
const periodError = ref('')
watch(selectedPeriod, () => {
  periodError.value = ''
})

function one(value) {
  return typeof value === 'string' ? value : ''
}

const view = computed(() => (one(route.query.view) === 'table' ? 'table' : 'chart'))
const selectedId = computed(() => {
  const raw = one(route.query.role)
  return /^\d+$/.test(raw) ? Number(raw) : null
})
const selectedRole = computed(
  () => analysis.value?.scores.find((s) => s.jobRoleId === selectedId.value) ?? null,
)
const statusView = computed(() => (analysis.value ? statusOf(analysis.value.status) : null))

function setQuery(patch) {
  const query = { ...route.query, ...patch }
  for (const key of Object.keys(query))
    if (query[key] === null || query[key] === '') delete query[key]
  router.replace({ name: 'Analysis', query })
}

const setView = (next) => setQuery({ view: next === 'table' ? 'table' : null })
const selectRole = (jobRoleId) => setQuery({ role: String(jobRoleId) })
const closePanel = () => setQuery({ role: null })

// 멘토 읽기 전용 공유(JL15): "멘토에게 공유"가 모달을 연다. 근거 패널로 보던 직무가 있으면 그 직무를 미리 고른다.
const shareOpen = ref(false)

// S-28 역할 희망 카드로 간다. 근거 패널로 보던 직무가 있으면 그 직무를 미리 고른다.
const openRoleCard = () =>
  router.push({
    name: 'RoleCard',
    query: selectedId.value ? { jobRoleId: String(selectedId.value) } : {},
  })

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const data = await getLatestAnalysis()
    if (seq !== requestSeq) return
    analysis.value = data
    if (data === null) await checkRecords(seq)
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    analysis.value = null
    error.value = err
  } finally {
    if (seq === requestSeq) {
      loading.value = false
      loaded.value = true
    }
  }
}

// 분석이 없을 때, 경험 기록이 하나도 없으면 분석 대신 기록하러 가자고 안내한다.
async function checkRecords(seq) {
  try {
    const page = await listExperiences({ page: 0, size: 1 })
    if (seq === requestSeq) hasRecords.value = (page.totalElements ?? page.content.length) > 0
  } catch {
    // 확인하지 못하면 분석하기를 그대로 보여 준다. 분석을 눌렀을 때 서버가 기록이 없는지 알려 준다.
    if (seq === requestSeq) hasRecords.value = null
  }
}

async function runAnalysis() {
  if (running.value) return
  running.value = true
  runError.value = null
  // 고른 기간을 서버 규칙대로 먼저 검사한다. 틀리면 요청하지 않는다.
  periodError.value = validatePeriod(selectedPeriod.value)
  if (periodError.value) {
    running.value = false
    return
  }
  const period = { ...selectedPeriod.value }
  if (
    !pendingRun ||
    pendingRun.periodStart !== period.periodStart ||
    pendingRun.periodEnd !== period.periodEnd
  ) {
    pendingRun = { ...period, key: crypto.randomUUID() }
  }
  try {
    // 201 응답의 스냅샷을 바로 쓴다. 본문이 없을 때만 최신 분석을 다시 읽는다.
    const created = (await createAnalysis(period, pendingRun.key)) ?? (await getLatestAnalysis())
    // 분석을 손에 넣었을 때만 키를 지운다. 못 읽었으면 키를 남겨 두고,
    // 다시 누르면 같은 키로 보내 서버가 이미 만든 분석을 돌려주게 한다(분석이 두 번 생기지 않는다).
    if (created) {
      pendingRun = null
      analysis.value = created
      error.value = null
    } else {
      runError.value = { message: '분석 결과를 불러오지 못했어요. 다시 눌러 주세요.' }
    }
  } catch (e) {
    const err = toApiError(e)
    // 서버가 분명히 거절했으면(4xx) 다음에는 새 키로 보낸다. 응답이 끊겼거나 서버 오류면 같은 키를 쓴다.
    if (err.status >= 400 && err.status < 500) pendingRun = null
    if (err.status === 403) {
      router.push('/')
      return
    }
    runError.value = err
  } finally {
    running.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="page">
    <header class="page__head">
      <div class="page__title">
        <h1>직무 분석</h1>
        <p v-if="analysis" class="page__meta">
          <span>
            마지막 분석 기간
            <time :datetime="analysis.periodStart">{{ analysis.periodStart }}</time>
            ~
            <time :datetime="analysis.periodEnd">{{ analysis.periodEnd }}</time>
          </span>
          <span class="status" :class="`status--${statusView.tone}`">{{ statusView.label }}</span>
        </p>
      </div>
      <div v-if="analysis" class="page__actions">
        <BaseButton variant="secondary" @click="openRoleCard">카드 만들기</BaseButton>
        <BaseButton variant="secondary" @click="shareOpen = true">멘토에게 공유</BaseButton>
        <BaseButton variant="secondary" :loading="running" @click="runAnalysis">
          다시 분석
        </BaseButton>
      </div>
    </header>

    <!-- 분석 기간: 기록이 있을 때만 보인다. 분석하기·다시 분석이 이 기간으로 요청한다. -->
    <BaseCard v-if="loaded && !error && (analysis || hasRecords !== false)">
      <PeriodPicker v-model="selectedPeriod" :error="periodError" :disabled="running" />
      <p class="hint">고른 기간은 다시 분석할 때 적용돼요</p>
    </BaseCard>

    <div v-if="loading && !loaded" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <!-- 분석 없음 -->
    <BaseCard v-else-if="!analysis">
      <BaseEmpty
        :message="
          hasRecords === false
            ? '아직 경험 기록이 없어요. 기록을 쌓으면 직무별로 분석해 드려요.'
            : '기록을 쌓고 분석해 보세요.'
        "
      >
        <BaseButton v-if="hasRecords === false" @click="router.push({ name: 'ExperienceNew' })">
          첫 경험 기록하기
        </BaseButton>
        <BaseButton v-else :loading="running" @click="runAnalysis">분석하기</BaseButton>
      </BaseEmpty>
      <p v-if="runError" class="notice notice--danger" role="alert">
        {{ runError.message }}
        <span v-if="runError.requestId" class="notice__id">문의 번호 {{ runError.requestId }}</span>
      </p>
    </BaseCard>

    <template v-else>
      <p v-if="analysis.status === 'STALE'" class="notice notice--warning" role="status">
        <span>기록이 바뀌었어요. 다시 분석해 주세요.</span>
        <BaseButton size="sm" :loading="running" @click="runAnalysis">다시 분석</BaseButton>
      </p>
      <p v-else-if="analysis.status === 'INVALIDATED'" class="notice notice--danger" role="status">
        <span>근거로 쓴 기록이 지워져서 이 분석은 믿기 어려워요. 다시 분석해 주세요.</span>
        <BaseButton size="sm" :loading="running" @click="runAnalysis">다시 분석</BaseButton>
      </p>
      <p v-if="runError" class="notice notice--danger" role="alert">
        <span>
          {{ runError.message }}
          <span v-if="runError.requestId" class="notice__id">
            문의 번호 {{ runError.requestId }}
          </span>
        </span>
      </p>

      <div class="workspace" :class="{ 'workspace--panel': selectedRole }">
        <div class="main">
          <BaseCard>
            <template #header>
              <div class="main__head">
                <h2 class="main__title">직무별 점수</h2>
                <div class="toggle" role="group" aria-label="보기 전환">
                  <button
                    type="button"
                    class="toggle__btn"
                    :aria-pressed="view === 'chart'"
                    @click="setView('chart')"
                  >
                    4분면
                  </button>
                  <button
                    type="button"
                    class="toggle__btn"
                    :aria-pressed="view === 'table'"
                    @click="setView('table')"
                  >
                    표
                  </button>
                </div>
              </div>
            </template>

            <BaseEmpty
              v-if="analysis.scores.length === 0"
              message="이 분석에는 직무별 점수가 없어요."
            />
            <QuadrantChart
              v-else-if="view === 'chart'"
              :scores="analysis.scores"
              :selected-id="selectedId"
              @select="selectRole"
            />
            <ScoreTable
              v-else
              :scores="analysis.scores"
              :selected-id="selectedId"
              @select="selectRole"
            />
          </BaseCard>

          <BriefingCard :analysis-id="analysis.id" :current="analysis.status === 'CURRENT'" />
        </div>

        <EvidencePanel
          v-if="selectedRole"
          :analysis-id="analysis.id"
          :role="selectedRole"
          :period-start="analysis.periodStart"
          :period-end="analysis.periodEnd"
          @close="closePanel"
        />
      </div>
    </template>

    <ShareCreateModal
      v-if="analysis"
      v-model="shareOpen"
      :analysis="analysis"
      :initial-role-id="selectedId"
    />
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  width: 100%;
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

.page__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.hint {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  margin-top: var(--space-1);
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

.notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
}

.notice--warning {
  background: var(--color-warning-50);
  color: var(--color-warning-600);
}

.notice--danger {
  background: var(--color-danger-50);
  color: var(--color-danger-600);
}

.notice__id {
  display: block;
  font-size: var(--font-size-xs);
}

.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
  align-items: start;
}

.main {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}

.main__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.main__title {
  font-size: var(--font-size-lg);
}

.toggle {
  display: inline-flex;
  padding: 2px;
  background: var(--color-neutral-100);
  border-radius: var(--radius-md);
}

.toggle__btn {
  min-height: 32px;
  padding: var(--space-1) var(--space-4);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.toggle__btn[aria-pressed='true'] {
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

@media (min-width: 900px) {
  .workspace--panel {
    grid-template-columns: minmax(0, 1fr) 380px;
  }
}
</style>
