<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { getCompare, hasAnyChange, holdReasonText, quadrantInfo, scoreText } from '@/api/compare'
import { getExperiment } from '@/api/experiments'
import AnalysisTimelineCard from '@/components/analysis/AnalysisTimelineCard.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-16 전후 비교. 실험의 시작 전 분석(beforeSnapshotId)과 회고 후 분석(afterSnapshotId)을
// GET /analyses/compare?before=&after= 로 비교해서 이 실험 직무의 두 축 점수·4분면·새 근거를 보여 준다.
// 완료되지 않은 실험이면 S-14 로 보낸다. 회고 후 분석이 아직 없으면 "재분석 중이에요"와 새로고침 버튼을 보여 준다.
// 아래에는 이 직무의 분석 이력을 잇는 "변화 흐름" 카드(AnalysisTimelineCard)가 따로 붙는다.
const route = useRoute()
const router = useRouter()

const id = computed(() => String(route.params.id))
const experiment = ref(null)
const compare = ref(null)
const loading = ref(false)
const error = ref(null)

// 비교할 수 없는 이유: 'reanalyzing'(회고 후 분석이 아직 없음) | 'no-before'(시작 전 분석이 없음) | ''(비교 가능)
const blocked = computed(() => {
  if (!experiment.value) return ''
  if (experiment.value.afterSnapshotId === null) return 'reanalyzing'
  if (experiment.value.beforeSnapshotId === null) return 'no-before'
  return ''
})

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const data = await getExperiment(id.value)
    if (seq !== requestSeq) return
    // 완료된 실험만 전후를 비교한다. 상태별 안내는 상세 화면(S-14)이 한다.
    if (data.status !== 'COMPLETED') {
      router.replace({ name: 'ExperimentDetail', params: { id: id.value } })
      return
    }
    experiment.value = data
    compare.value = null
    if (data.beforeSnapshotId === null || data.afterSnapshotId === null) return
    const result = await getCompare(data.beforeSnapshotId, data.afterSnapshotId, data.jobRoleId)
    if (seq !== requestSeq) return
    compare.value = result
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    compare.value = null
    error.value = err
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(
  id,
  () => {
    if (route.name !== 'ExperimentCompare') return
    // 다른 실험으로 바뀌면 이전 실험과 비교 결과를 바로 지운다.
    experiment.value = null
    compare.value = null
    load()
  },
  { immediate: true },
)

const changed = computed(() => (compare.value ? hasAnyChange(compare.value) : false))
const role = computed(() => compare.value?.role ?? null)

const rows = computed(() => {
  if (!role.value) return []
  return [
    {
      key: 'experience',
      label: '해본 정도',
      ...pick(role.value.experience),
      change: role.value.experienceChange,
    },
    {
      key: 'preference',
      label: '다시 하고 싶은 정도',
      ...pick(role.value.preference),
      change: role.value.preferenceChange,
    },
  ]
})

function pick(pair) {
  return { before: scoreText(pair.before), after: scoreText(pair.after) }
}

// 점수가 미확인인 이유. 전·후 이유가 같으면 한 번만 보여 준다.
const holdNotes = computed(() => {
  const hold = role.value?.holdReason
  if (!hold) return []
  const before = holdReasonText(hold.before)
  const after = holdReasonText(hold.after)
  if (before && before === after) return [before]
  return [before && `전: ${before}`, after && `후: ${after}`].filter(Boolean)
})

// 분석 뒤에 근거 기록을 고치면 STALE, 지우면 INVALIDATED 가 된다. 전·후 어느 쪽이든 그러면
// 저장된 점수와 새 근거가 지금 기록과 다를 수 있어서 안내한다.
const UNRELIABLE = ['STALE', 'INVALIDATED']
const unreliable = computed(() =>
  [compare.value?.before?.status, compare.value?.after?.status].some((s) => UNRELIABLE.includes(s)),
)

const beforeQuadrant = computed(() => quadrantInfo(role.value?.quadrant.before))
const afterQuadrant = computed(() => quadrantInfo(role.value?.quadrant.after))

function period(snapshot) {
  const fmt = (text) => (typeof text === 'string' ? text.slice(5, 10).replace('-', '/') : '')
  return snapshot?.periodStart && snapshot?.periodEnd
    ? `${fmt(snapshot.periodStart)}~${fmt(snapshot.periodEnd)}`
    : ''
}

const EVIDENCE_LABELS = { EXPERIENCE: '경험', CHECKIN: '체크인', RETRO: '실험 회고' }

// 새 근거를 눌렀을 때 가는 곳: 경험·체크인은 경험 상세(S-08), 회고는 실험 상세(S-14).
function evidenceLink(item) {
  if (item.sourceType === 'RETRO' && item.experimentId) {
    return { name: 'ExperimentDetail', params: { id: item.experimentId } }
  }
  if (item.experienceId) return { name: 'ExperienceDetail', params: { id: item.experienceId } }
  return null
}

const proposalLink = computed(() => ({
  name: 'ExperimentProposal',
  query: experiment.value?.jobRoleId ? { jobRoleId: String(experiment.value.jobRoleId) } : {},
}))

// S-28 역할 희망 카드: 이 실험의 직무와 실험을 미리 고른 채로 연다.
const roleCardLink = computed(() => ({
  name: 'RoleCard',
  query: {
    ...(experiment.value?.jobRoleId ? { jobRoleId: String(experiment.value.jobRoleId) } : {}),
    experimentId: id.value,
  },
}))
</script>

<template>
  <div class="page">
    <nav aria-label="이동">
      <RouterLink :to="{ name: 'ExperimentDetail', params: { id } }">← 실험 상세</RouterLink>
    </nav>

    <div v-if="loading && !experiment" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error && !experiment"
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
        <h1>전후 비교</h1>
        <p class="plan">
          <span class="plan__task">{{ experiment.task }}</span>
          <span class="plan__meta">
            <RouterLink
              v-if="experiment.jobRoleId"
              :to="{ name: 'JobDetail', params: { id: experiment.jobRoleId } }"
            >
              {{ experiment.jobRoleName || '직무 보기' }}
            </RouterLink>
          </span>
        </p>
        <p v-if="compare && (period(compare.before) || period(compare.after))" class="basis">
          <span v-if="period(compare.before)">전: {{ period(compare.before) }} 분석</span>
          <span v-if="period(compare.after)">후: {{ period(compare.after) }} 분석</span>
        </p>
      </header>

      <!-- 비교할 수 없을 때 -->
      <BaseCard v-if="blocked === 'reanalyzing'">
        <div class="wait" role="status">
          <p class="wait__title">재분석 중이에요.</p>
          <p class="muted">회고를 저장하면 새 기록으로 다시 분석해요. 끝나면 비교가 보여요.</p>
          <BaseButton variant="secondary" :loading="loading" @click="load">새로고침</BaseButton>
        </div>
      </BaseCard>

      <BaseCard v-else-if="blocked === 'no-before'">
        <div class="wait" role="status">
          <p class="wait__title">비교할 이전 분석이 없어요.</p>
          <p class="muted">이 실험을 시작할 때의 분석 기록이 없어서 전후를 비교할 수 없어요.</p>
          <BaseButton variant="secondary" @click="router.push({ name: 'Analysis' })">
            분석 보기
          </BaseButton>
        </div>
      </BaseCard>

      <!-- 비교 결과 불러오기 -->
      <div v-else-if="loading && !compare" class="page__center"><BaseSpinner size="lg" /></div>

      <LoadError
        v-else-if="error"
        :message="error.status === 404 ? '비교할 분석을 찾을 수 없어요.' : error.message"
        :request-id="error.requestId"
      >
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty v-else-if="compare && !role" message="이 직무의 비교 정보가 없어요." />

      <template v-else-if="compare">
        <p v-if="unreliable" class="same" role="status">
          분석 뒤에 기록이 바뀌거나 지워졌어요. 이 비교는 분석할 때의 기록 기준이라 지금 기록과 다를
          수 있어요.
        </p>
        <p v-if="!changed" class="same" role="status">달라진 점이 아직 없어요.</p>

        <BaseCard title="두 축 변화">
          <div class="table-wrap">
            <table class="table">
              <caption class="sr-only">
                실험 전후 두 축 점수 변화
              </caption>
              <thead>
                <tr>
                  <th scope="col">항목</th>
                  <th scope="col">전</th>
                  <th scope="col">후</th>
                  <th scope="col">변화</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in rows" :key="row.key">
                  <th scope="row">{{ row.label }}</th>
                  <td :class="{ muted: row.before === '미확인' }">{{ row.before }}</td>
                  <td :class="{ muted: row.after === '미확인' }">{{ row.after }}</td>
                  <td>
                    <span class="change" :class="`change--${row.change.kind}`">
                      {{ row.change.text }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul v-if="holdNotes.length" class="hold">
            <li v-for="note in holdNotes" :key="note">미확인: {{ note }}</li>
          </ul>
        </BaseCard>

        <BaseCard title="4분면 변화">
          <p class="quadrant">
            <span class="quadrant__item" :class="`quadrant__item--${beforeQuadrant.tone}`">
              {{ beforeQuadrant.label }}
            </span>
            <span aria-hidden="true">→</span>
            <span class="sr-only">에서</span>
            <span class="quadrant__item" :class="`quadrant__item--${afterQuadrant.tone}`">
              {{ afterQuadrant.label }}
            </span>
          </p>
          <p v-if="!role.quadrantChanged" class="muted quadrant__note">4분면 자리는 그대로예요.</p>
        </BaseCard>

        <BaseCard v-if="compare.newEvidence.length" title="새 근거">
          <ul class="evidence">
            <li v-for="item in compare.newEvidence" :key="item.key">
              <span class="evidence__type">{{ EVIDENCE_LABELS[item.sourceType] ?? '근거' }}</span>
              <RouterLink v-if="evidenceLink(item)" :to="evidenceLink(item)">
                {{ item.title || '제목 없음' }}
              </RouterLink>
              <span v-else>{{ item.title || '제목 없음' }}</span>
              <span v-if="item.date" class="muted evidence__date">{{ item.date }}</span>
            </li>
          </ul>
        </BaseCard>
      </template>

      <!-- 변화 흐름(JL10 확장): 위쪽 비교와 따로 불러온다. 이 카드가 실패해도 비교는 그대로 보인다. -->
      <AnalysisTimelineCard
        v-if="experiment.jobRoleId"
        :job-role-id="experiment.jobRoleId"
        :job-role-name="experiment.jobRoleName"
        :experiment-id="experiment.id"
        :after-snapshot-id="experiment.afterSnapshotId"
      />

      <div class="actions">
        <BaseButton variant="secondary" @click="router.push({ name: 'Analysis' })">
          분석 보기
        </BaseButton>
        <BaseButton variant="secondary" @click="router.push(roleCardLink)">
          역할 희망 카드 만들기
        </BaseButton>
        <BaseButton @click="router.push(proposalLink)">다음 실험 제안받기</BaseButton>
      </div>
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
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
  margin-top: var(--space-2);
}

.plan__task {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.plan__meta {
  font-size: var(--font-size-sm);
}

.basis {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-4);
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.muted {
  color: var(--color-text-muted);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.wait {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
}

.wait__title {
  font-weight: var(--font-weight-medium);
}

.same {
  padding: var(--space-3) var(--space-4);
  background: var(--color-neutral-100);
  border-radius: var(--radius-md);
}

.hold {
  margin-top: var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.table-wrap {
  overflow-x: auto;
}

.table {
  width: 100%;
  border-collapse: collapse;
}

.table th,
.table td {
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--color-border);
  text-align: left;
  vertical-align: top;
}

.table thead th {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.table tbody th {
  font-weight: var(--font-weight-medium);
}

.change {
  font-weight: var(--font-weight-medium);
  white-space: nowrap;
}

.change--up,
.change--new {
  color: var(--color-success-600);
}

.change--down,
.change--lost {
  color: var(--color-danger-600);
}

.change--same,
.change--unknown {
  color: var(--color-text-muted);
  font-weight: var(--font-weight-regular, normal);
}

.quadrant {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.quadrant__item {
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
  background: var(--color-neutral-100);
  color: var(--color-neutral-700);
  font-weight: var(--font-weight-medium);
}

.quadrant__item--primary {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.quadrant__item--success {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.quadrant__item--warning {
  background: var(--color-warning-50);
  color: var(--color-warning-600);
}

.quadrant__note {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
}

.evidence {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.evidence li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--space-1) var(--space-3);
  overflow-wrap: anywhere;
}

.evidence__type {
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-neutral-100);
  font-size: var(--font-size-xs);
  color: var(--color-neutral-700);
  white-space: nowrap;
}

.evidence__date {
  font-size: var(--font-size-sm);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}

@media (max-width: 480px) {
  .actions > * {
    flex: 1 1 100%;
  }
}
</style>
