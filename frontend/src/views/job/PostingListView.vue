<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import {
  CAREER_CONDITIONS,
  getMyInterestRoleIds,
  listPostings,
  POSTING_SORTS,
} from '@/api/postings'
import { showInterestRoleHint } from '@/api/postingListRules'
import { useAuthStore } from '@/stores/auth'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LivePostingPanel from '@/components/posting/LivePostingPanel.vue'
import PostingCard from '@/components/posting/PostingCard.vue'
import SkillPicker from '@/components/posting/SkillPicker.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-19 공고 검색. 공개 화면이라 비회원도 쓴다. 추천순과 "내 공백 역량"만 회원 전용이라
// 비회원에게는 비활성으로 두고 API 를 부르지 않는다(부르면 401 로 로그인 화면에 튕긴다).
// 검색 조건과 쪽은 모두 주소 쿼리에 둔다(?tab=&keyword=&jobRoleId=&skillId=&skillName=&requirementType=
// &competencyId=&competencyName=&career=&gapOnly=&includeExpired=&sort=&page=). 그래서 새로고침·뒤로 가기·링크 공유에도 같은 결과가 나온다.
const PAGE_SIZE = 10
const COMPETENCY_NAME_MAX = 30

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

function one(value) {
  return typeof value === 'string' ? value : ''
}

const isLive = computed(() => one(route.query.tab) === 'live')

// --- 주소에서 읽은 조건. 비회원이 못 쓰는 값은 주소에 있어도 쓰지 않는다. ---
const filters = computed(() => {
  const q = route.query
  const sort = one(q.sort)
  const skillId = /^\d+$/.test(one(q.skillId)) ? one(q.skillId) : ''
  const competencyId = /^[1-9]\d*$/.test(one(q.competencyId)) ? one(q.competencyId) : ''
  return {
    keyword: one(q.keyword),
    jobRoleId: /^\d+$/.test(one(q.jobRoleId)) ? one(q.jobRoleId) : '',
    skillId,
    skillName: skillId ? one(q.skillName) : '',
    // 필수/우대 구분은 기술을 고른 뒤에만 적용된다.
    requirementType: skillId && one(q.requirementType) === 'REQUIRED' ? 'REQUIRED' : '',
    // 공백 분석(S-22)에서 넘어오는 역량 조건. 양의 정수 문자열일 때만 받는다. 이름은 칩에 보여 줄 표시 전용이다.
    competencyId,
    competencyName: competencyId ? one(q.competencyName).trim().slice(0, COMPETENCY_NAME_MAX) : '',
    career: ['NEWCOMER', 'EXPERIENCED'].includes(one(q.career)) ? one(q.career) : '',
    gapOnly: auth.isLoggedIn && one(q.gapOnly) === 'true',
    includeExpired: one(q.includeExpired) === 'true',
    sort: sort === 'latest' || (sort === 'recommended' && auth.isLoggedIn) ? sort : 'deadline',
  }
})
const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

const hasFilter = computed(() => {
  const f = filters.value
  return Boolean(
    f.keyword ||
    f.jobRoleId ||
    f.skillId ||
    f.competencyId ||
    f.career ||
    f.gapOnly ||
    f.includeExpired,
  )
})

// --- 조건 바꾸기: 주소를 바꾸면 아래 watch 가 다시 불러온다 ---
function setQuery(patch) {
  const query = { ...route.query, ...patch }
  if (!('page' in patch)) delete query.page
  for (const key of Object.keys(query)) {
    if (query[key] === '' || query[key] === null || query[key] === false) delete query[key]
  }
  router.push({ name: 'PostingList', query })
}

function resetFilters() {
  router.push({ name: 'PostingList' })
}

function selectTab(live) {
  router.push({ name: 'PostingList', query: live ? { tab: 'live' } : {} })
}

const keywordInput = ref(filters.value.keyword)
watch(
  () => filters.value.keyword,
  (value) => {
    keywordInput.value = value
  },
)

const search = () => setQuery({ keyword: keywordInput.value.trim() })
const onSkillSelect = (skill) =>
  setQuery({ skillId: String(skill.id), skillName: skill.name, requirementType: '' })
const onCompetencyClear = () => setQuery({ competencyId: '', competencyName: '' })
const onSkillClear = () => setQuery({ skillId: '', skillName: '', requirementType: '' })
const toggle = (key) => (event) => setQuery({ [key]: event.target.checked ? 'true' : '' })
const onRequiredOnly = (event) =>
  setQuery({ requirementType: event.target.checked ? 'REQUIRED' : '' })

function goToPage(next) {
  if (next >= 0 && next < totalPages.value) setQuery({ page: next > 0 ? String(next) : '' })
}

// 로그인하면 돌아올 수 있도록 지금 주소를 redirect 로 넘긴다.
const loginLink = computed(() => ({ path: '/login', query: { redirect: route.fullPath } }))

// --- 직무 선택지 ---
const roles = ref([])
onMounted(async () => {
  try {
    roles.value = await listJobRoles()
  } catch {
    // 직무 목록을 못 받아도 검색은 쓸 수 있다. 직무 선택칸만 비어 있다.
  }
})

// --- 추천순 안내: 관심 직무가 없으면 추천순이 일치율 순서와 같아 보인다 ---
const interestRoleIds = ref(null) // null = 아직 모름
const interestHint = computed(() =>
  showInterestRoleHint({
    sort: filters.value.sort,
    isLoggedIn: auth.isLoggedIn,
    interestRoleIds: interestRoleIds.value,
  }),
)
watch(
  () => filters.value.sort === 'recommended' && auth.isLoggedIn,
  async (needed) => {
    if (!needed || interestRoleIds.value !== null) return
    try {
      interestRoleIds.value = await getMyInterestRoleIds()
    } catch {
      // 안내용이라 실패하면 안내만 보이지 않는다.
    }
  },
  { immediate: true },
)

// --- 목록 ---
const items = ref([])
const totalElements = ref(0)
const loading = ref(false)
const loaded = ref(false)
const error = ref(null)
const totalPages = computed(() => Math.max(1, Math.ceil(totalElements.value / PAGE_SIZE)))

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  const f = filters.value
  try {
    const data = await listPostings({
      jobRoleId: f.jobRoleId,
      keyword: f.keyword,
      skillId: f.skillId,
      competencyId: f.competencyId,
      requirementType: f.requirementType,
      career: f.career,
      gapOnly: f.gapOnly ? true : '',
      includeExpired: f.includeExpired ? true : '',
      // 기본 정렬(마감 임박순)은 보내지 않는다.
      sort: f.sort === 'deadline' ? '' : f.sort,
      page: page.value,
      size: PAGE_SIZE,
    })
    if (seq !== requestSeq) return
    items.value = data.content
    totalElements.value = data.totalElements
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

// 등록 탭의 조건·쪽·로그인 여부가 바뀔 때만 다시 부른다.
watch(
  () => (isLive.value ? null : JSON.stringify([filters.value, page.value])),
  (key) => {
    if (key !== null && route.name === 'PostingList') load()
  },
  { immediate: true },
)
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1>공고 검색</h1>
      <div class="tabs" role="group" aria-label="공고 종류">
        <button type="button" class="tabs__btn" :aria-pressed="!isLive" @click="selectTab(false)">
          등록 공고
        </button>
        <button type="button" class="tabs__btn" :aria-pressed="isLive" @click="selectTab(true)">
          실시간 공공기관
        </button>
      </div>
    </header>

    <LivePostingPanel v-if="isLive" />

    <template v-else>
      <p v-if="filters.competencyId" class="chip">
        <span class="chip__text">역량: {{ filters.competencyName || '선택한 역량' }}</span>
        <button
          type="button"
          class="chip__remove"
          aria-label="역량 조건 빼기"
          @click="onCompetencyClear"
        >
          ×
        </button>
      </p>

      <BaseCard as="form" role="search" aria-label="등록 공고 검색" @submit.prevent="search">
        <div class="search">
          <div class="search__keyword">
            <BaseInput
              v-model="keywordInput"
              label="검색어"
              type="search"
              placeholder="회사나 공고 제목"
            />
          </div>
          <BaseButton type="submit">검색</BaseButton>
        </div>

        <div class="filters">
          <BaseSelect
            :model-value="filters.jobRoleId"
            label="직무"
            @update:model-value="setQuery({ jobRoleId: String($event) })"
          >
            <option value="">전체</option>
            <option v-for="role in roles" :key="role.id" :value="String(role.id)">
              {{ role.name }}
            </option>
          </BaseSelect>
          <SkillPicker
            :skill-name="filters.skillName || (filters.skillId ? `기술 ${filters.skillId}` : '')"
            @select="onSkillSelect"
            @clear="onSkillClear"
          />
          <BaseSelect
            :model-value="filters.career"
            label="경력"
            @update:model-value="setQuery({ career: String($event) })"
          >
            <option value="">전체</option>
            <option
              v-for="c in CAREER_CONDITIONS.filter((c) => c.value !== 'ANY')"
              :key="c.value"
              :value="c.value"
            >
              {{ c.label }}
            </option>
          </BaseSelect>
        </div>

        <div class="checks">
          <label class="check" :class="{ 'check--off': !filters.skillId }">
            <input
              type="checkbox"
              :checked="filters.requirementType === 'REQUIRED'"
              :disabled="!filters.skillId"
              @change="onRequiredOnly"
            />
            필수만
          </label>
          <label class="check" :class="{ 'check--off': !auth.isLoggedIn }">
            <input
              type="checkbox"
              :checked="filters.gapOnly"
              :disabled="!auth.isLoggedIn"
              @change="toggle('gapOnly')($event)"
            />
            내 공백 역량
          </label>
          <label class="check">
            <input
              type="checkbox"
              :checked="filters.includeExpired"
              @change="toggle('includeExpired')($event)"
            />
            마감 포함
          </label>
        </div>
        <p v-if="!filters.skillId" class="note">필수만 보려면 먼저 기술을 골라 주세요.</p>
        <p v-if="!auth.isLoggedIn" class="note">
          추천순과 내 공백 역량은 <RouterLink :to="loginLink">로그인</RouterLink>하면 쓸 수 있어요.
        </p>

        <div class="sort">
          <BaseSelect
            :model-value="filters.sort"
            label="정렬"
            @update:model-value="setQuery({ sort: $event === 'deadline' ? '' : String($event) })"
          >
            <option
              v-for="s in POSTING_SORTS"
              :key="s.value"
              :value="s.value"
              :disabled="s.memberOnly && !auth.isLoggedIn"
            >
              {{ s.label }}{{ s.memberOnly && !auth.isLoggedIn ? ' (로그인 필요)' : '' }}
            </option>
          </BaseSelect>
          <BaseButton v-if="hasFilter" variant="ghost" size="sm" @click="resetFilters">
            필터 초기화
          </BaseButton>
        </div>
        <p v-if="interestHint" class="hint">
          관심 직무를 고르면 그 직무 공고를 먼저 보여 드려요
          <RouterLink :to="{ name: 'MyPage' }">관심 직무 고르기</RouterLink>
        </p>
      </BaseCard>

      <p v-if="loaded && !error" class="page__count" aria-live="polite">총 {{ totalElements }}건</p>

      <div v-if="loading && !loaded" class="page__center"><BaseSpinner size="lg" /></div>

      <LoadError
        v-else-if="error && !loaded"
        :message="error.message"
        :request-id="error.requestId"
      >
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <template v-else>
        <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
          <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
        </LoadError>

        <BaseEmpty
          v-else-if="items.length === 0 && !loading && !hasFilter"
          message="등록된 공고가 아직 없어요."
        />

        <BaseEmpty v-else-if="items.length === 0 && !loading" message="조건에 맞는 공고가 없어요.">
          <BaseButton variant="secondary" @click="resetFilters">필터 초기화</BaseButton>
        </BaseEmpty>

        <div v-if="loading" class="page__center"><BaseSpinner /></div>

        <ul
          v-if="items.length"
          class="list"
          :class="{ 'list--busy': loading }"
          :aria-busy="loading"
        >
          <li v-for="item in items" :key="item.id">
            <PostingCard :posting="item" :show-match="filters.sort === 'recommended'" />
          </li>
        </ul>

        <nav v-if="totalPages > 1" class="pager" aria-label="페이지 이동">
          <BaseButton
            variant="secondary"
            size="sm"
            :disabled="page <= 0"
            @click="goToPage(page - 1)"
          >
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

.tabs {
  display: inline-flex;
  padding: 2px;
  background: var(--color-neutral-100);
  border-radius: var(--radius-md);
}

.tabs__btn {
  min-height: 36px;
  padding: var(--space-1) var(--space-4);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.tabs__btn[aria-pressed='true'] {
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.chip {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  max-width: 100%;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
  background: var(--color-primary-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-primary-700);
}

.chip__text {
  min-width: 0;
  overflow-wrap: anywhere;
}

.chip__remove {
  flex: none;
  min-width: 32px;
  min-height: 32px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: inherit;
  font-size: var(--font-size-md);
  line-height: 1;
}

.search {
  display: flex;
  align-items: flex-end;
  gap: var(--space-2);
}

.search__keyword {
  flex: 1;
  min-width: 0;
}

.filters {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: start;
  gap: var(--space-3);
  margin-top: var(--space-3);
}

.checks {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-5);
  margin-top: var(--space-3);
}

.check {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 32px;
}

.check input {
  width: 18px;
  height: 18px;
}

.check--off {
  color: var(--color-text-muted);
}

.note {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.hint {
  margin-top: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.sort {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--space-3);
  margin-top: var(--space-3);
}

.sort > :first-child {
  flex: 0 1 14rem;
  min-width: 0;
}

.list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.list--busy {
  opacity: 0.6;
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

@media (max-width: 767px) {
  .filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .filters {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
