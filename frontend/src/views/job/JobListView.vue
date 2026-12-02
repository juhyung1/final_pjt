<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-17 직무 목록. 공개 화면이라 회원 전용 API 는 부르지 않는다.
// 검색어는 주소의 쿼리(?keyword=)에 둔다. 그래서 새로고침이나 뒤로 가기를 해도 보던 결과로 돌아온다.
const MAX_CHIPS = 3

const route = useRoute()
const router = useRouter()

const keywordInput = ref('')
const items = ref([])
const loading = ref(false)
const loaded = ref(false)
const error = ref(null)

// 지금 적용된 검색어(입력칸이 아니라 주소 기준)
const keyword = computed(() => (typeof route.query.keyword === 'string' ? route.query.keyword : ''))

function search() {
  const next = keywordInput.value.trim()
  router.push({ name: 'JobList', query: next ? { keyword: next } : {} })
}

function resetSearch() {
  router.push({ name: 'JobList' })
}

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const rows = await listJobRoles({ keyword: keyword.value.trim() })
    if (seq !== requestSeq) return
    items.value = rows
    loaded.value = true
  } catch (e) {
    if (seq !== requestSeq) return
    // 이전 검색어의 결과가 오류와 함께 남아 새 검색 결과처럼 보이지 않게 지운다.
    items.value = []
    error.value = toApiError(e)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(
  keyword,
  (value) => {
    if (route.name !== 'JobList') return
    keywordInput.value = value
    load()
  },
  { immediate: true },
)
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1>직무</h1>
      <p class="page__lead">직무 4종이 하는 일과 필요한 역량을 나란히 살펴봐요.</p>
    </header>

    <BaseCard as="form" class="search" role="search" aria-label="직무 검색" @submit.prevent="search">
      <div class="search__row">
        <BaseInput
          v-model="keywordInput"
          class="search__input"
          label="검색어"
          type="search"
          placeholder="직무 이름이나 역량으로 찾아요"
        />
        <BaseButton type="submit">검색</BaseButton>
      </div>
      <div v-if="keyword" class="search__reset">
        <BaseButton variant="ghost" size="sm" @click="resetSearch">검색 초기화</BaseButton>
      </div>
    </BaseCard>

    <p v-if="loaded && !error" class="page__count" aria-live="polite">총 {{ items.length }}개</p>

    <div v-if="loading && !loaded" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty
        v-else-if="items.length === 0 && !loading && !keyword"
        message="아직 등록된 직무가 없어요."
      />

      <BaseEmpty v-else-if="items.length === 0 && !loading" message="조건에 맞는 직무가 없어요.">
        <BaseButton variant="secondary" @click="resetSearch">검색 초기화</BaseButton>
      </BaseEmpty>

      <div v-if="loading" class="page__center"><BaseSpinner /></div>

      <ul v-if="items.length" class="grid" :class="{ 'grid--busy': loading }" :aria-busy="loading">
        <li v-for="job in items" :key="job.id" class="item">
          <BaseCard as="article" class="item__card">
            <h2 class="item__name">
              <RouterLink class="item__link" :to="{ name: 'JobDetail', params: { id: job.id } }">
                {{ job.name }}
              </RouterLink>
            </h2>
            <p class="item__summary">{{ job.summary || job.description }}</p>
            <ul v-if="job.coreCompetencies.length" class="chips" aria-label="핵심 역량">
              <li v-for="c in job.coreCompetencies.slice(0, MAX_CHIPS)" :key="c.competencyId">
                {{ c.name }}
              </li>
              <li v-if="job.coreCompetencies.length > MAX_CHIPS" class="chips__more">
                +{{ job.coreCompetencies.length - MAX_CHIPS }}
              </li>
            </ul>
            <RouterLink
              class="item__postings"
              :to="{ name: 'PostingList', query: { jobRoleId: String(job.id) } }"
            >
              공고 보기
            </RouterLink>
          </BaseCard>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.page__lead {
  margin-top: var(--space-1);
  color: var(--color-text-muted);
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

.search__row {
  display: flex;
  align-items: flex-end;
  gap: var(--space-3);
}

.search__input {
  flex: 1;
  min-width: 0;
}

/* BaseInput 은 class 를 안쪽 input 에 붙인다. 그래서 줄의 첫 칸(감싸는 요소)을 줄여야
   360px에서 검색 버튼이 카드 밖으로 밀리지 않는다. */
.search__row > :first-child {
  flex: 1;
  min-width: 0;
}

.search__row > :last-child {
  flex-shrink: 0;
}

.search__reset {
  display: flex;
  justify-content: flex-end;
  margin-top: var(--space-3);
}

.grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--space-4);
}

.grid--busy {
  opacity: 0.6;
}

.item {
  position: relative;
  display: flex;
  border-radius: var(--radius-lg);
}

.item:has(.item__link:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.item__card {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.item__card :deep(.card__body) {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-3);
}

.item__name {
  font-size: var(--font-size-lg);
}

.item__link {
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

.item__summary {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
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
  font-size: var(--font-size-sm);
}

.chips .chips__more {
  background: var(--color-neutral-100);
  color: var(--color-text-muted);
}

/* 카드 전체 링크 위에 올려서 따로 눌리게 한다. */
.item__postings {
  position: relative;
  align-self: flex-start;
  margin-top: auto;
  font-size: var(--font-size-sm);
  color: var(--color-link);
}

@media (max-width: 1023px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
