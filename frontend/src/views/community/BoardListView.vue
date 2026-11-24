<script setup>
/**
 * 커뮤니티 게시판: 분류 탭(?category=FREE|REVIEW, 생략=전체), 페이지(?page=), 최신순
 * ?authorId= 면 그 회원의 글만(프로필 '글 모두 보기')
 * 챌린지 인증 후기는 '후기' 분류에 챌린지 이름 표시
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getPosts } from '@/api/postApi'
import { useAuthStore } from '@/stores/auth'
import { CATEGORY_LABEL, postTime } from '@/utils/community'
import { overflowLastPage, pageFromQuery, replacePage } from '@/utils/paging'
import LoadError from '@/components/common/LoadError.vue'

const PAGE_SIZE = 20
const TABS = [
  { value: 'ALL', label: '전체' },
  { value: 'FREE', label: '자유' },
  { value: 'REVIEW', label: '후기' },
]

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const tab = computed(() => (TABS.some((t) => t.value === route.query.category) ? route.query.category : 'ALL'))
const page = computed(() => pageFromQuery(route.query.page))

const authorId = computed(() => {
  const n = Number(route.query.authorId)
  return Number.isInteger(n) && n > 0 ? n : null
})

const data = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const totalPages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.totalCount / PAGE_SIZE)) : 1))

let controller = null

async function load() {
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await getPosts(
      { category: tab.value === 'ALL' ? undefined : tab.value, authorId: authorId.value, page: page.value, size: PAGE_SIZE },
      { signal: controller.signal },
    )
    const last = overflowLastPage(res, page.value, PAGE_SIZE)
    if (last) return replacePage(router, route, last)
    data.value = res
  } catch (e) {
    if (e.code === 'ERR_CANCELED') return
    data.value = null
    errorMessage.value = e.apiError?.message ?? '불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

function selectTab(value) {
  router.push({ query: { category: value === 'ALL' ? undefined : value, authorId: authorId.value ?? undefined } })
}
function goPage(p) {
  router.push({ query: { ...route.query, page: p === 1 ? undefined : p } })
}

const writeTo = computed(() => ({ name: 'post-new', query: tab.value === 'REVIEW' ? { category: 'REVIEW' } : {} }))

watch([tab, page, authorId], load, { immediate: true })
onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <section>
    <div class="head">
      <h1>커뮤니티</h1>
      <RouterLink v-if="auth.isLoggedIn" :to="writeTo" class="button primary">글쓰기</RouterLink>
      <RouterLink v-else-if="auth.restored" :to="{ name: 'login', query: { redirect: route.fullPath } }" class="button">로그인하고 글쓰기</RouterLink>
    </div>

    <p v-if="authorId" class="filter">
      <span>
        <RouterLink :to="{ name: 'member', params: { id: authorId } }">{{ data?.items[0]?.author.nickname ?? '이 회원' }}</RouterLink>님이 쓴 글
      </span>
      <RouterLink :to="{ query: { ...route.query, authorId: undefined, page: undefined } }" class="small">× 모든 글 보기</RouterLink>
    </p>

    <div class="tabs" role="tablist" aria-label="게시판 분류">
      <button
        v-for="t in TABS"
        :key="t.value"
        type="button"
        role="tab"
        :aria-selected="tab === t.value"
        :class="{ 'is-active': tab === t.value }"
        @click="selectTab(t.value)"
      >
        {{ t.label }}
      </button>
    </div>

    <p v-if="loading && !data" class="muted">불러오는 중…</p>
    <LoadError v-else-if="errorMessage" :message="errorMessage" @retry="load" />
    <p v-else-if="data && data.items.length === 0" class="empty muted">아직 글이 없어요. 첫 글을 남겨 보세요.</p>
    <template v-else-if="data">
      <ul class="list" :class="{ 'is-stale': loading }">
        <li v-for="p in data.items" :key="p.postId">
          <span class="cat" :class="`is-${p.category.toLowerCase()}`">{{ CATEGORY_LABEL[p.category] }}</span>
          <div class="main">
            <RouterLink :to="{ name: 'post', params: { id: p.postId } }" class="title">
              {{ p.title }}<span v-if="p.commentCount" class="count"> [{{ p.commentCount }}]</span>
            </RouterLink>
            <span v-if="p.challenge" class="challenge small">🏅 {{ p.challenge.title }}</span>
          </div>
          <span class="meta small muted">
            <span :class="{ gone: p.author.withdrawn }">{{ p.author.nickname }}</span> · {{ postTime(p.createdAt) }}
          </span>
        </li>
      </ul>

      <nav v-if="totalPages > 1" class="pager" aria-label="페이지">
        <button type="button" :disabled="page <= 1" @click="goPage(page - 1)">이전</button>
        <span>{{ page }} / {{ totalPages }}</span>
        <button type="button" :disabled="page >= totalPages" @click="goPage(page + 1)">다음</button>
      </nav>
    </template>
  </section>
</template>

<style scoped>
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.button {
  display: inline-block;
  padding: 0.45rem 0.9rem;
  border: 1px solid var(--line);
  border-radius: 8px;
  text-decoration: none;
}
.primary {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}
.tabs {
  display: flex;
  gap: 0.25rem;
  margin: 1rem 0;
  border-bottom: 1px solid var(--line);
}
.tabs button {
  margin-bottom: -1px;
  border: 1px solid transparent;
  border-radius: 8px 8px 0 0;
  background: none;
  color: var(--muted);
}
.tabs button.is-active {
  border-color: var(--line);
  border-bottom-color: var(--bg);
  background: var(--bg);
  color: var(--text);
  font-weight: 600;
}
.filter {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: baseline;
  margin: 0.75rem 0 0;
  padding: 0.5rem 0.8rem;
  border-radius: 8px;
  background: var(--surface-2);
}
.empty {
  padding: 2rem 0;
  text-align: center;
}
.list {
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--line);
}
.list.is-stale {
  opacity: 0.6;
}
.list li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  padding: 0.7rem 0.25rem;
  border-bottom: 1px solid var(--line);
}
.cat {
  flex: none;
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: var(--surface-2);
  color: var(--muted);
}
.cat.is-review {
  border: 1px solid var(--accent);
  background: none;
  color: var(--accent);
}
.main {
  display: grid;
  flex: 1;
  min-width: 0;
}
.title {
  overflow: hidden;
  color: var(--text);
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.title:hover {
  color: var(--accent);
}
.count {
  color: var(--accent);
  font-size: 0.85rem;
}
.challenge {
  color: var(--muted);
}
.meta {
  margin-left: auto;
}
.gone {
  font-style: italic;
}
.small {
  font-size: 0.82rem;
}
.pager {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 0.75rem;
  margin-top: 1rem;
}
</style>
