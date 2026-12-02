<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { baselineTypeLabel, getJobRole, getJobRoleBaseline } from '@/api/jobRoles'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useAuthStore } from '@/stores/auth'

// S-18 직무 상세. 직무 정보는 공개, 기준선 비교는 회원 전용이다.
// 비회원은 기준선 API 를 부르지 않고 로그인 안내를 보여 준다(부르면 401 로 로그인 화면에 튕긴다).
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const id = computed(() => String(route.params.id))
const role = ref(null)
const loading = ref(false)
const error = ref(null)

const baseline = ref(null)
const baselineLoading = ref(false)
const baselineError = ref(null)

const loginTo = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

let roleSeq = 0
async function load() {
  const seq = ++roleSeq
  loading.value = true
  error.value = null
  try {
    const data = await getJobRole(id.value)
    if (seq !== roleSeq) return
    role.value = data
  } catch (e) {
    if (seq !== roleSeq) return
    role.value = null
    error.value = toApiError(e)
  } finally {
    if (seq === roleSeq) loading.value = false
  }
}

let baselineSeq = 0
async function loadBaseline() {
  const seq = ++baselineSeq
  baseline.value = null
  baselineError.value = null
  // 비회원은 부르지 않는다.
  if (!auth.isLoggedIn) {
    baselineLoading.value = false
    return
  }
  baselineLoading.value = true
  try {
    const data = await getJobRoleBaseline(id.value)
    if (seq !== baselineSeq) return
    baseline.value = data
  } catch (e) {
    if (seq !== baselineSeq) return
    baselineError.value = toApiError(e)
  } finally {
    if (seq === baselineSeq) baselineLoading.value = false
  }
}

// 직무 정보가 먼저 보이도록 기준선은 따로 불러온다.
watch(
  id,
  () => {
    if (route.name !== 'JobDetail') return
    role.value = null
    load()
  },
  { immediate: true },
)

watch(
  [id, () => auth.isLoggedIn],
  () => {
    if (route.name !== 'JobDetail') return
    loadBaseline()
  },
  { immediate: true },
)

const recordedCount = computed(() => baseline.value?.items.filter((i) => i.hasRecord).length ?? 0)

// 출처·기준일 한 줄 요약(제목 아래). 상세한 목록은 맨 아래 "출처·기준일"에 있다.
const sourceSummary = computed(() => {
  const sources = role.value?.sources ?? []
  const dates = sources.map((s) => s.baseDate).filter(Boolean)
  if (!sources.length) return ''
  const latest = dates.length ? [...dates].sort().at(-1) : null
  return latest ? `출처 ${sources.length}곳 · 기준일 ${latest}` : `출처 ${sources.length}곳`
})

function goPostings() {
  router.push({ name: 'PostingList', query: { jobRoleId: id.value } })
}

// 아래 두 화면은 회원 전용이라 비회원이 누르면 라우터가 로그인 화면으로 보내고, 로그인 뒤 돌아온다.
function goGap() {
  router.push({ name: 'JobGap', params: { id: id.value } })
}

function goExperiment() {
  router.push({ name: 'ExperimentProposal', query: { jobRoleId: id.value } })
}

function formatDate(value) {
  return typeof value === 'string' ? value.slice(0, 10) : ''
}
</script>

<template>
  <div class="page">
    <nav aria-label="이동">
      <RouterLink :to="{ name: 'JobList' }">← 직무 목록</RouterLink>
    </nav>

    <div v-if="loading && !role" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      :message="error.status === 404 ? '직무를 찾을 수 없어요.' : error.message"
      :request-id="error.requestId"
    >
      <BaseButton v-if="error.status !== 404" variant="secondary" @click="load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'JobList' })">
        목록으로
      </BaseButton>
    </LoadError>

    <template v-else-if="role">
      <header class="page__head">
        <h1>{{ role.name }}</h1>
        <p v-if="sourceSummary" class="page__meta">{{ sourceSummary }}</p>
        <p v-if="role.summary" class="page__summary">{{ role.summary }}</p>
      </header>

      <BaseCard title="하는 일">
        <p class="text">{{ role.description }}</p>
      </BaseCard>

      <BaseCard title="핵심 역량">
        <ul v-if="role.coreCompetencies.length" class="chips">
          <li v-for="c in role.coreCompetencies" :key="c.competencyId">{{ c.name }}</li>
        </ul>
        <p v-else class="muted">등록된 핵심 역량이 없어요.</p>
      </BaseCard>

      <BaseCard title="예시 작업">
        <ul v-if="role.exampleTasks.length" class="bullets">
          <li v-for="task in role.exampleTasks" :key="task">{{ task }}</li>
        </ul>
        <p v-else class="muted">등록된 예시 작업이 없어요.</p>
      </BaseCard>

      <BaseCard title="커리어넷 설명">
        <template v-if="role.careernet">
          <p v-if="role.careernet.jobName" class="careernet__name">
            커리어넷 직업명: {{ role.careernet.jobName }}
          </p>
          <p class="text">{{ role.careernet.summary }}</p>
          <p v-if="role.careernet.syncedAt" class="muted careernet__sync">
            {{ formatDate(role.careernet.syncedAt) }}에 가져왔어요.
          </p>
        </template>
        <p v-else class="muted">커리어넷 설명이 아직 없어요.</p>
      </BaseCard>

      <BaseCard title="내 기록과 비교">
        <template v-if="!auth.isLoggedIn">
          <p class="text">로그인하면 이 직무의 기준선과 내 경험 기록을 견줘 볼 수 있어요.</p>
          <p class="section__action">
            <RouterLink :to="loginTo">로그인하기</RouterLink>
          </p>
        </template>

        <div v-else-if="baselineLoading" class="page__center"><BaseSpinner /></div>

        <LoadError
          v-else-if="baselineError"
          :message="baselineError.message"
          :request-id="baselineError.requestId"
        >
          <BaseButton variant="secondary" @click="loadBaseline">다시 시도</BaseButton>
        </LoadError>

        <template v-else-if="baseline">
          <p class="baseline__meta">
            {{ baselineTypeLabel(baseline.baselineType) }}
            <template v-if="baseline.source"> · 출처 {{ baseline.source }}</template>
            <template v-if="baseline.baseDate"> · 기준일 {{ baseline.baseDate }}</template>
          </p>
          <template v-if="baseline.items.length">
            <p class="baseline__count" aria-live="polite">
              <!-- 0개를 "기록 없음"처럼 보이게 하지 않는다. 항목의 "미확인"과 같은 뜻으로 맞춘다. -->
              <template v-if="recordedCount > 0">
                {{ baseline.items.length }}개 중 {{ recordedCount }}개에 내 기록이 있어요.
              </template>
              <template v-else>
                {{ baseline.items.length }}개 모두 아직 기록에서 확인하지 못했어요.
              </template>
            </p>
            <ul class="baseline">
              <li v-for="item in baseline.items" :key="item.id" class="baseline__item">
                <span class="baseline__name">{{ item.name }}</span>
                <span
                  class="badge"
                  :class="item.hasRecord ? 'badge--done' : 'badge--unknown'"
                >
                  {{ item.hasRecord ? '내 기록 있음' : '미확인' }}
                </span>
              </li>
            </ul>
          </template>
          <p v-else class="muted">이 직무의 기준선 항목이 아직 없어요.</p>
          <p class="muted baseline__hint">
            '미확인'은 기록이 없다는 뜻이 아니라, 아직 기록에서 확인하지 못했다는 뜻이에요.
          </p>
        </template>
      </BaseCard>

      <BaseCard title="출처·기준일">
        <ul v-if="role.sources.length" class="sources">
          <li v-for="s in role.sources" :key="s.name" class="sources__item">
            <span>{{ s.name }}</span>
            <span class="muted">{{ s.baseDate ? `기준일 ${s.baseDate}` : '기준일 확인 중' }}</span>
          </li>
        </ul>
        <p v-else class="muted">출처 정보가 아직 없어요.</p>
        <p class="muted sources__note">
          공공데이터(NCS)와 커리어넷 정보를 바탕으로 보여 줘요. 실제 채용 요건과 다를 수 있어요.
        </p>
      </BaseCard>

      <section class="next" aria-label="다음 단계">
        <div class="next__buttons">
          <BaseButton @click="goPostings">공고 보기</BaseButton>
          <BaseButton variant="secondary" @click="goGap">경험 공백 보기</BaseButton>
          <BaseButton variant="secondary" @click="goExperiment">이 직무 실험 제안</BaseButton>
        </div>
        <p v-if="!auth.isLoggedIn" class="muted next__hint">
          경험 공백 보기와 실험 제안은 로그인하면 쓸 수 있어요.
        </p>
      </section>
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
  padding: var(--space-6);
}

.page__head {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.page__meta {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__summary {
  margin-top: var(--space-2);
}

.muted {
  color: var(--color-text-muted);
}

.text {
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.chips li {
  padding: var(--space-1) var(--space-3);
  background: var(--color-primary-50);
  border-radius: var(--radius-full);
  color: var(--color-primary-700);
  font-weight: var(--font-weight-medium);
  font-size: var(--font-size-sm);
}

.bullets {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-left: var(--space-5);
  list-style: disc;
}

.careernet__name {
  margin-bottom: var(--space-2);
  font-weight: var(--font-weight-medium);
}

.careernet__sync {
  margin-top: var(--space-3);
  font-size: var(--font-size-sm);
}

.section__action {
  margin-top: var(--space-3);
}

.baseline__meta {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.baseline__count {
  margin-top: var(--space-2);
  font-weight: var(--font-weight-medium);
}

.baseline {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.baseline__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.baseline__name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.badge {
  flex: none;
  padding: var(--space-1) var(--space-3);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.badge--done {
  background: var(--color-success-50);
  color: var(--color-success-600);
}

.badge--unknown {
  background: var(--color-neutral-100);
  color: var(--color-text-muted);
}

.baseline__hint {
  margin-top: var(--space-3);
  font-size: var(--font-size-sm);
}

.sources {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.sources__item {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: var(--space-1) var(--space-3);
}

.sources__note {
  margin-top: var(--space-3);
  font-size: var(--font-size-sm);
}

.next__buttons {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.next__hint {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
}
</style>
