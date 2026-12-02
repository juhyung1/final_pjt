<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { EXPERIMENT_STATUSES, listExperiments } from '@/api/experiments'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import ExperimentFormModal from '@/components/experiment/ExperimentFormModal.vue'
import ExperimentStatusBadge from '@/components/experiment/ExperimentStatusBadge.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-13 실험 목록. 상태 탭(?status=)과 쪽(?page=)은 주소의 쿼리에 둬서 새로고침·뒤로 가기에도 유지한다.
// S-12 의 "직접 작성하기"는 ?new=1(&jobRoleId=)로 넘어와 작성 모달을 연다. 한 번 읽고 주소에서 지운다.
const PAGE_SIZE = 10
const STATUS_TABS = [{ value: '', label: '전체' }, ...EXPERIMENT_STATUSES]

const route = useRoute()
const router = useRouter()

const items = ref([])
const totalElements = ref(0)
const loading = ref(false)
const loaded = ref(false)
const error = ref(null)

function one(value) {
  return typeof value === 'string' ? value : ''
}

const status = computed(() => {
  const value = one(route.query.status)
  return EXPERIMENT_STATUSES.some((s) => s.value === value) ? value : ''
})
const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))
const totalPages = computed(() => Math.max(1, Math.ceil(totalElements.value / PAGE_SIZE)))

function setQuery(patch) {
  const query = { ...route.query, ...patch }
  for (const key of Object.keys(query))
    if (query[key] === '' || query[key] === null) delete query[key]
  router.push({ name: 'ExperimentList', query })
}

const selectStatus = (value) => setQuery({ status: value, page: '' })
const goToPage = (next) => {
  if (next >= 0 && next < totalPages.value) setQuery({ page: next > 0 ? String(next) : '' })
}

// --- 직접 작성 모달 ---
const formOpen = ref(false)
const defaultJobRoleId = ref(null)

if (route.query.new === '1') {
  defaultJobRoleId.value = one(route.query.jobRoleId) || null
  formOpen.value = true
  const rest = { ...route.query }
  delete rest.new
  delete rest.jobRoleId
  router.replace({ name: 'ExperimentList', query: rest })
}

function openForm() {
  defaultJobRoleId.value = null
  formOpen.value = true
}

function onSaved(experiment) {
  router.push({ name: 'ExperimentDetail', params: { id: experiment.id } })
}

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const data = await listExperiments({ status: status.value, page: page.value, size: PAGE_SIZE })
    if (seq !== requestSeq) return
    items.value = data.content
    totalElements.value = data.totalElements ?? data.content.length
    loaded.value = true
    // 지워서 쪽수가 줄었을 때처럼 없는 쪽을 보고 있으면 마지막 쪽으로 옮긴다.
    if (data.content.length === 0 && page.value > 0 && totalElements.value > 0) {
      router.replace({
        name: 'ExperimentList',
        query: { ...route.query, page: String(totalPages.value - 1) },
      })
    }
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

// 상태·쪽이 바뀔 때만 다시 부른다(모달 쿼리를 지우는 것으로는 부르지 않는다).
watch(
  () => `${status.value}|${page.value}`,
  () => {
    if (route.name === 'ExperimentList') load()
  },
  { immediate: true },
)
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1>실험</h1>
      <div class="page__actions">
        <BaseButton @click="router.push({ name: 'ExperimentProposal' })">AI 제안 받기</BaseButton>
        <BaseButton variant="secondary" @click="openForm">직접 작성</BaseButton>
      </div>
    </header>

    <div class="tabs" role="group" aria-label="상태별 보기">
      <button
        v-for="tab in STATUS_TABS"
        :key="tab.value"
        type="button"
        class="tabs__btn"
        :aria-pressed="status === tab.value"
        @click="selectStatus(tab.value)"
      >
        {{ tab.label }}
      </button>
    </div>

    <p v-if="loaded && !error" class="page__count" aria-live="polite">총 {{ totalElements }}건</p>

    <div v-if="loading && !loaded" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty
        v-else-if="items.length === 0 && !loading && status === ''"
        message="아직 실험이 없어요. 작게 시작해 볼까요?"
      >
        <BaseButton @click="router.push({ name: 'ExperimentProposal' })">AI 제안 받기</BaseButton>
      </BaseEmpty>

      <BaseEmpty v-else-if="items.length === 0 && !loading" message="이 상태의 실험이 없어요.">
        <BaseButton variant="secondary" @click="selectStatus('')">전체 보기</BaseButton>
      </BaseEmpty>

      <div v-if="loading" class="page__center"><BaseSpinner /></div>

      <ul v-if="items.length" class="list" :class="{ 'list--busy': loading }" :aria-busy="loading">
        <li v-for="item in items" :key="item.id" class="item">
          <BaseCard as="article">
            <div class="item__meta">
              <ExperimentStatusBadge :status="item.status" />
              <span v-if="item.jobRoleName">{{ item.jobRoleName }}</span>
              <span v-if="item.budgetMinutes" class="item__minutes"
                >{{ item.budgetMinutes }}분</span
              >
            </div>
            <h2 class="item__task">
              <RouterLink
                class="item__link"
                :to="{ name: 'ExperimentDetail', params: { id: item.id } }"
              >
                {{ item.task }}
              </RouterLink>
            </h2>
          </BaseCard>
        </li>
      </ul>

      <nav v-if="totalPages > 1" class="pager" aria-label="페이지 이동">
        <BaseButton variant="secondary" size="sm" :disabled="page <= 0" @click="goToPage(page - 1)">
          이전
        </BaseButton>
        <span class="pager__now">{{ page + 1 }} / {{ totalPages }}</span>
        <BaseButton
          variant="secondary"
          size="sm"
          :disabled="page + 1 >= totalPages"
          @click="goToPage(page + 1)"
        >
          다음
        </BaseButton>
      </nav>
    </template>

    <ExperimentFormModal
      v-model="formOpen"
      :default-job-role-id="defaultJobRoleId"
      @saved="onSaved"
    />
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.page__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.page__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.page__count {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.tabs__btn {
  min-height: 36px;
  padding: var(--space-1) var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
  color: var(--color-text);
}

.tabs__btn:hover {
  background: var(--color-neutral-100);
}

.tabs__btn[aria-pressed='true'] {
  background: var(--color-primary-600);
  border-color: var(--color-primary-600);
  color: var(--color-text-inverse);
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.list--busy {
  opacity: 0.6;
}

.item {
  position: relative;
  border-radius: var(--radius-lg);
}

.item:has(.item__link:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.item__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.item__minutes::before {
  content: '·';
  margin-right: var(--space-2);
}

.item__task {
  margin-top: var(--space-2);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-base);
}

.item__link {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  color: var(--color-text);
  text-decoration: none;
}

/* 카드 어디를 눌러도 상세로 가도록 링크를 카드 전체로 넓힌다. */
.item__link::after {
  content: '';
  position: absolute;
  inset: 0;
}

.item__link:focus-visible {
  outline: none;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-4);
}

.pager__now {
  font-size: var(--font-size-sm);
}
</style>
