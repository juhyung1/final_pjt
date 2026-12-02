<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { EXPERIENCE_TYPES, listCompetencies, listExperiences } from '@/api/experiences'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import CompetencyTagList from '@/components/record/CompetencyTagList.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-06 경험 기록 목록. 필터와 페이지는 주소의 쿼리(?from=&to=&type=&competencyId=&page=)에 둔다.
// 그래서 새로고침이나 뒤로 가기를 해도 보던 목록으로 돌아온다.
const PAGE_SIZE = 10

const route = useRoute()
const router = useRouter()

const filters = reactive({ from: '', to: '', type: '', competencyId: '' })
const page = ref(0)
const items = ref([])
const totalElements = ref(0)
const loading = ref(false)
const loaded = ref(false)
const error = ref(null)
const competencyOptions = ref([])

const totalPages = computed(() => Math.max(1, Math.ceil(totalElements.value / PAGE_SIZE)))
const rangeError = computed(() =>
  filters.from && filters.to && filters.from > filters.to ? '시작일이 끝나는 날짜보다 늦어요.' : '',
)

function one(value) {
  return typeof value === 'string' ? value : ''
}

// 지금 적용된 필터가 있는지(입력칸이 아니라 주소 기준)
const hasFilter = computed(() =>
  ['from', 'to', 'type', 'competencyId'].some((key) => one(route.query[key]) !== ''),
)

function readQuery() {
  const q = route.query
  filters.from = one(q.from)
  filters.to = one(q.to)
  filters.type = one(q.type)
  filters.competencyId = one(q.competencyId)
  page.value = Math.max(0, Number.parseInt(one(q.page), 10) || 0)
}

function pushQuery(nextPage) {
  const query = { ...filters, page: nextPage > 0 ? String(nextPage) : '' }
  for (const key of Object.keys(query)) if (query[key] === '') delete query[key]
  router.push({ name: 'ExperienceList', query })
}

function applyFilters() {
  if (rangeError.value) return
  pushQuery(0)
}

function resetFilters() {
  router.push({ name: 'ExperienceList' })
}

function goToPage(next) {
  if (next < 0 || next >= totalPages.value) return
  pushQuery(next)
}

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const data = await listExperiences({
      from: filters.from,
      to: filters.to,
      type: filters.type,
      competencyId: filters.competencyId,
      page: page.value,
      size: PAGE_SIZE,
      sort: 'doneDate,desc',
    })
    if (seq !== requestSeq) return
    items.value = data.content
    totalElements.value = data.totalElements ?? data.content.length
    loaded.value = true
    // 지워서 쪽수가 줄었을 때처럼 없는 쪽을 보고 있으면 마지막 쪽으로 옮긴다.
    if (data.content.length === 0 && page.value > 0 && totalElements.value > 0) {
      router.replace({ query: { ...route.query, page: String(totalPages.value - 1) } })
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

watch(
  () => route.query,
  () => {
    if (route.name !== 'ExperienceList') return
    readQuery()
    load()
  },
  { immediate: true },
)

onMounted(async () => {
  try {
    competencyOptions.value = await listCompetencies()
  } catch {
    // 역량 선택지를 못 받아도 목록은 쓸 수 있다. 역량 필터만 비어 있다.
  }
})
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1>경험 기록</h1>
      <BaseButton @click="router.push({ name: 'ExperienceNew' })">새 기록</BaseButton>
    </header>

    <BaseCard as="form" class="filters" role="search" aria-label="경험 기록 필터" @submit.prevent>
      <div class="filters__grid">
        <BaseInput
          v-model="filters.from"
          label="시작일"
          type="date"
          :error="rangeError"
          @change="applyFilters"
        />
        <BaseInput v-model="filters.to" label="끝나는 날짜" type="date" @change="applyFilters" />
        <BaseSelect v-model="filters.type" label="종류" @change="applyFilters">
          <option value="">전체</option>
          <option v-for="t in EXPERIENCE_TYPES" :key="t.value" :value="t.value">
            {{ t.label }}
          </option>
        </BaseSelect>
        <BaseSelect v-model="filters.competencyId" label="역량" @change="applyFilters">
          <option value="">전체</option>
          <option v-for="c in competencyOptions" :key="c.id" :value="String(c.id)">
            {{ c.name }}
          </option>
        </BaseSelect>
      </div>
      <div v-if="hasFilter" class="filters__reset">
        <BaseButton variant="ghost" size="sm" @click="resetFilters">필터 초기화</BaseButton>
      </div>
    </BaseCard>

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
        v-else-if="items.length === 0 && !loading && !hasFilter"
        message="아직 기록이 없어요."
      >
        <BaseButton @click="router.push({ name: 'ExperienceNew' })">첫 경험 기록하기</BaseButton>
      </BaseEmpty>

      <BaseEmpty v-else-if="items.length === 0 && !loading" message="조건에 맞는 항목이 없어요.">
        <BaseButton variant="secondary" @click="resetFilters">필터 초기화</BaseButton>
      </BaseEmpty>

      <div v-if="loading" class="page__center"><BaseSpinner /></div>

      <ul v-if="items.length" class="list" :class="{ 'list--busy': loading }" :aria-busy="loading">
        <li v-for="item in items" :key="item.id" class="item">
          <BaseCard as="article">
            <div class="item__meta">
              <time :datetime="item.doneDate">{{ item.doneDate }}</time>
              <ExperienceTypeBadge :type="item.type" />
            </div>
            <h2 class="item__task">
              <RouterLink
                class="item__link"
                :to="{ name: 'ExperienceDetail', params: { id: item.id } }"
              >
                {{ item.task }}
              </RouterLink>
            </h2>
            <CompetencyTagList class="item__tags" :tags="item.competencies" />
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

.page__count {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.filters__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-3);
}

.filters__reset {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--space-3);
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
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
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

.item__tags {
  margin-top: var(--space-3);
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

@media (max-width: 1023px) {
  .filters__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .filters__grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
