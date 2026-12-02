<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { LIVE_KEYWORDS, listLivePostings, safeUrl } from '@/api/postings'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import DeadlineBadge from './DeadlineBadge.vue'

// S-19 실시간 공공기관 탭. NCS 정보통신 고정이라 키워드만 받는다(정렬·필터 없음, 마감 임박순).
// 키워드(?keyword=)와 쪽(?page=)은 주소 쿼리에 둔다. 서버가 한 번에 목록 전체를 주므로 쪽은 화면에서 나눈다.
const PAGE_SIZE = 10

const route = useRoute()
const router = useRouter()

function one(value) {
  return typeof value === 'string' ? value : ''
}

const keyword = computed(() => one(route.query.keyword))
const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

const keywordInput = ref(keyword.value)
watch(keyword, (value) => {
  keywordInput.value = value
})

const items = ref([])
const fetchedAt = ref(null)
const stale = ref(false)
const loading = ref(false)
const loaded = ref(false)
const error = ref(null)

const totalPages = computed(() => Math.max(1, Math.ceil(items.value.length / PAGE_SIZE)))
// 없는 쪽을 가리키는 주소(?page=99)는 마지막 쪽으로 본다.
const currentPage = computed(() => Math.min(page.value, totalPages.value - 1))
const visible = computed(() =>
  items.value.slice(currentPage.value * PAGE_SIZE, currentPage.value * PAGE_SIZE + PAGE_SIZE),
)

function setQuery(next) {
  const query = { tab: 'live' }
  if (next.keyword) query.keyword = next.keyword
  if (next.page > 0) query.page = String(next.page)
  router.push({ name: 'PostingList', query })
}

const search = () => setQuery({ keyword: keywordInput.value.trim(), page: 0 })
const pickKeyword = (value) => setQuery({ keyword: keyword.value === value ? '' : value, page: 0 })
const goToPage = (next) => {
  if (next >= 0 && next < totalPages.value) setQuery({ keyword: keyword.value, page: next })
}

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const data = await listLivePostings(keyword.value)
    if (seq !== requestSeq) return
    items.value = data.content
    fetchedAt.value = data.fetchedAt
    stale.value = data.stale
    loaded.value = true
  } catch (e) {
    if (seq !== requestSeq) return
    error.value = toApiError(e)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

// 키워드가 바뀔 때만 다시 부른다(쪽 이동은 이미 받은 목록을 나눠 보여 준다).
watch(keyword, load, { immediate: true })

function formatFetchedAt(value) {
  return typeof value === 'string' ? value.slice(0, 16).replace('T', ' ') : ''
}
</script>

<template>
  <div class="live">
    <BaseCard
      as="form"
      role="search"
      aria-label="실시간 공공기관 공고 검색"
      @submit.prevent="search"
    >
      <div class="live__search">
        <div class="live__keyword">
          <BaseInput
            v-model="keywordInput"
            label="키워드"
            type="search"
            placeholder="제목이나 기관 이름"
          />
        </div>
        <BaseButton type="submit">검색</BaseButton>
      </div>
      <div class="live__chips" role="group" aria-label="추천 키워드">
        <span class="live__chips-label">추천 키워드</span>
        <button
          v-for="word in LIVE_KEYWORDS"
          :key="word"
          type="button"
          class="live__chip"
          :aria-pressed="keyword === word"
          @click="pickKeyword(word)"
        >
          {{ word }}
        </button>
      </div>
    </BaseCard>

    <p v-if="stale" class="live__stale" role="status">
      최신이 아닐 수 있어요. 새로 받아 오지 못해서 마지막으로 받은 내용을 보여 드려요.
    </p>
    <p v-if="loaded && !error" class="live__count" aria-live="polite">
      총 {{ items.length }}건
      <span v-if="fetchedAt">· 기준 {{ formatFetchedAt(fetchedAt) }}</span>
    </p>

    <div v-if="loading && !loaded" class="live__center"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty v-else-if="items.length === 0 && !loading" message="조건에 맞는 공고가 없어요.">
        <BaseButton v-if="keyword" variant="secondary" @click="setQuery({ keyword: '', page: 0 })">
          키워드 지우기
        </BaseButton>
      </BaseEmpty>

      <div v-if="loading" class="live__center"><BaseSpinner /></div>

      <ul v-if="visible.length" class="live__list" :class="{ 'live__list--busy': loading }">
        <li v-for="item in visible" :key="item.id">
          <BaseCard as="article">
            <div class="item__top">
              <p class="item__meta">
                <span class="item__institution">{{ item.institution }}</span>
                <span v-if="item.recruitType">{{ item.recruitType }}</span>
                <span v-if="item.hireTypes.length">{{ item.hireTypes.join(', ') }}</span>
                <span v-if="item.regions.length">{{ item.regions.join(', ') }}</span>
              </p>
              <DeadlineBadge :end-date="item.endDate" />
            </div>
            <h2 class="item__title">
              <a
                v-if="safeUrl(item.sourceUrl)"
                :href="safeUrl(item.sourceUrl)"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ item.title }}<span class="item__external"> (새 탭에서 열려요)</span>
              </a>
              <template v-else>{{ item.title }}</template>
            </h2>
          </BaseCard>
        </li>
      </ul>

      <nav v-if="totalPages > 1" class="pager" aria-label="페이지 이동">
        <BaseButton
          variant="secondary"
          size="sm"
          :disabled="currentPage <= 0"
          @click="goToPage(currentPage - 1)"
        >
          이전
        </BaseButton>
        <span class="pager__now">{{ currentPage + 1 }} / {{ totalPages }}</span>
        <BaseButton
          variant="secondary"
          size="sm"
          :disabled="currentPage + 1 >= totalPages"
          @click="goToPage(currentPage + 1)"
        >
          다음
        </BaseButton>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.live {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.live__search {
  display: flex;
  align-items: flex-end;
  gap: var(--space-2);
}

.live__keyword {
  flex: 1;
  min-width: 0;
}

.live__chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-3);
}

.live__chips-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.live__chip {
  min-height: 32px;
  padding: var(--space-1) var(--space-3);
  background: var(--color-surface);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
}

.live__chip:hover {
  background: var(--color-neutral-100);
}

.live__chip[aria-pressed='true'] {
  background: var(--color-primary-600);
  border-color: var(--color-primary-600);
  color: var(--color-text-inverse);
}

.live__stale {
  padding: var(--space-3) var(--space-4);
  background: var(--color-warning-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-warning-600);
}

.live__count {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.live__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.live__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.live__list--busy {
  opacity: 0.6;
}

.item__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.item__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
  min-width: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.item__institution {
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.item__title {
  margin-top: var(--space-2);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-base);
  overflow-wrap: anywhere;
}

/* 새 탭 안내는 화면 읽기 도구에만 들려 준다. */
.item__external {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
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
