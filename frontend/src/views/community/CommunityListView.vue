<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { listJobRoles } from '@/api/jobRoles'
import { BOARD_TYPES, DEFAULT_BOARD, KEYWORD_MAX, formatDateTime, isBoardType, listPosts } from '@/api/posts'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import PostAuthor from '@/components/community/PostAuthor.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useAuthStore } from '@/stores/auth'

// S-23 게시판 목록 (공개). 조건은 모두 주소 쿼리(board·jobRoleId·keyword·page)에 둬서
// 새로고침·뒤로 가기·링크 공유에도 같은 목록이 나온다(공고 검색 S-19 와 같은 방식).
// 쿼리 board 는 API 의 boardType 값을 그대로 쓴다(REVIEW·MENTOR_QA·FREE).
const PAGE_SIZE = 20

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const one = (v) => (Array.isArray(v) ? (v[0] ?? '') : (v ?? ''))
const filters = computed(() => {
  const q = route.query
  return {
    board: isBoardType(one(q.board)) ? one(q.board) : DEFAULT_BOARD,
    jobRoleId: /^\d+$/.test(one(q.jobRoleId)) ? one(q.jobRoleId) : '',
    keyword: one(q.keyword).slice(0, KEYWORD_MAX),
  }
})
const page = computed(() => Math.max(0, Number.parseInt(one(route.query.page), 10) || 0))

function setQuery(patch) {
  const query = { ...route.query, ...patch }
  if (!('page' in patch)) delete query.page
  for (const key of Object.keys(query)) {
    if (query[key] === '' || query[key] === null) delete query[key]
  }
  router.push({ name: 'CommunityList', query })
}

// 탭을 바꾸면 검색어·직무는 그대로 두고 첫 쪽부터 본다.
const selectBoard = (board) => setQuery({ board })

const keywordInput = ref(filters.value.keyword)
watch(
  () => filters.value.keyword,
  (value) => {
    keywordInput.value = value
  },
)
const search = () => setQuery({ keyword: keywordInput.value.trim() })

// 글쓰기: 지금 탭을 미리 고른 채로 연다. 비회원은 로그인 후 돌아온다.
const writeLink = computed(() => ({ name: 'PostNew', query: { board: filters.value.board } }))
const loginLink = computed(() => ({
  path: '/login',
  query: { redirect: router.resolve(writeLink.value).fullPath },
}))

const roles = ref([])
onMounted(async () => {
  try {
    roles.value = await listJobRoles()
  } catch {
    // 직무 목록을 못 받아도 글 목록은 본다. 직무 선택칸만 비어 있다.
  }
})

const items = ref([])
const totalElements = ref(0)
const loading = ref(false)
const loaded = ref(false)
const error = ref(null)
const totalPages = computed(() => Math.max(1, Math.ceil(totalElements.value / PAGE_SIZE)))

function goToPage(next) {
  if (next >= 0 && next < totalPages.value) setQuery({ page: next > 0 ? String(next) : '' })
}

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  const f = filters.value
  try {
    const data = await listPosts({
      boardType: f.board,
      jobRoleId: f.jobRoleId,
      keyword: f.keyword,
      page: page.value,
      size: PAGE_SIZE,
    })
    if (seq !== requestSeq) return
    items.value = data.content
    totalElements.value = data.totalElements ?? 0
    loaded.value = true
    // 글이 지워져 쪽수가 줄었을 때처럼 없는 쪽이면 마지막 쪽으로 옮긴다.
    if (data.content.length === 0 && page.value > 0 && totalElements.value > 0) {
      router.replace({ query: { ...route.query, page: String(totalPages.value - 1) } })
    }
  } catch (e) {
    if (seq !== requestSeq) return
    error.value = toApiError(e)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(
  () => (route.name === 'CommunityList' ? JSON.stringify([filters.value, page.value]) : null),
  (key) => {
    if (key !== null) load()
  },
  { immediate: true },
)

const hasFilter = computed(() => Boolean(filters.value.jobRoleId || filters.value.keyword))
</script>

<template>
  <div class="page">
    <header class="page__head">
      <div class="page__title">
        <h1>커뮤니티</h1>
        <BaseButton v-if="auth.isLoggedIn" @click="router.push(writeLink)">글쓰기</BaseButton>
        <RouterLink v-else class="page__login" :to="loginLink">로그인하고 글쓰기</RouterLink>
      </div>
      <div class="tabs" role="group" aria-label="게시판">
        <button
          v-for="b in BOARD_TYPES"
          :key="b.value"
          type="button"
          class="tabs__btn"
          :aria-pressed="filters.board === b.value"
          @click="selectBoard(b.value)"
        >
          {{ b.label }}
        </button>
      </div>
    </header>

    <BaseCard as="form" role="search" aria-label="게시글 검색" @submit.prevent="search">
      <div class="search">
        <div class="search__role">
          <BaseSelect
            :model-value="filters.jobRoleId"
            label="직무"
            @update:model-value="setQuery({ jobRoleId: String($event) })"
          >
            <option value="">전체</option>
            <option v-for="role in roles" :key="role.id" :value="String(role.id)">{{ role.name }}</option>
          </BaseSelect>
        </div>
        <div class="search__keyword">
          <BaseInput
            v-model="keywordInput"
            label="검색어"
            type="search"
            placeholder="제목이나 본문"
            :maxlength="KEYWORD_MAX"
          />
        </div>
        <BaseButton type="submit">검색</BaseButton>
      </div>
    </BaseCard>

    <div v-if="loading && !loaded" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="loaded">
      <p class="page__count" aria-live="polite">총 {{ totalElements }}건</p>

      <BaseEmpty
        v-if="items.length === 0"
        :message="hasFilter ? '조건에 맞는 글이 없어요' : '아직 글이 없어요'"
      >
        <BaseButton v-if="hasFilter" variant="secondary" @click="router.push({ name: 'CommunityList', query: { board: filters.board } })">
          조건 지우기
        </BaseButton>
        <BaseButton v-else-if="auth.isLoggedIn" @click="router.push(writeLink)">첫 글 쓰기</BaseButton>
        <RouterLink v-else :to="loginLink">로그인하고 첫 글 쓰기</RouterLink>
      </BaseEmpty>

      <ul v-else class="list" :class="{ 'list--busy': loading }" :aria-busy="loading">
        <li v-for="post in items" :key="post.id" class="row">
          <RouterLink class="row__title" :to="{ name: 'PostDetail', params: { id: post.id } }">
            {{ post.title }}
            <span v-if="post.commentCount" class="row__comments" :aria-label="`댓글 ${post.commentCount}개`">
              [{{ post.commentCount }}]
            </span>
          </RouterLink>
          <div class="row__meta">
            <PostAuthor :author="post.author" />
            <span v-if="post.jobRoleName">{{ post.jobRoleName }}</span>
            <time :datetime="post.createdAt">{{ formatDateTime(post.createdAt) }}</time>
          </div>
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
  flex-direction: column;
  gap: var(--space-3);
}

.page__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.page__login {
  font-size: var(--font-size-sm);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.page__count {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.tabs {
  display: inline-flex;
  align-self: flex-start;
  max-width: 100%;
  padding: 2px;
  overflow-x: auto;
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
  white-space: nowrap;
}

.tabs__btn[aria-pressed='true'] {
  background: var(--color-surface);
  box-shadow: var(--shadow-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.search {
  display: flex;
  align-items: flex-end;
  gap: var(--space-2);
}

.search__role {
  flex: none;
  width: 11rem;
}

.search__keyword {
  flex: 1;
  min-width: 0;
}

.list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.list--busy {
  opacity: 0.6;
}

.row {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3) var(--space-4);
  min-width: 0;
}

.row + .row {
  border-top: 1px solid var(--color-border);
}

.row__title {
  overflow: hidden;
  color: var(--color-text);
  font-weight: var(--font-weight-medium);
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row__title:hover {
  text-decoration: underline;
}

.row__comments {
  color: var(--color-primary-600);
  font-size: var(--font-size-sm);
}

.row__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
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

@media (max-width: 480px) {
  .search {
    flex-wrap: wrap;
  }

  .search__role {
    width: 100%;
  }
}
</style>
