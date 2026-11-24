<script setup>
/**
 * 챌린지 목록: 상태 탭(?status=), 페이지(?page=). 기본은 '진행 중'
 * 운영자에게는 '챌린지 등록' 버튼
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getChallenges } from '@/api/challengeApi'
import { useAuthStore } from '@/stores/auth'
import CoverImage from '@/components/common/CoverImage.vue'
import { STATUS_LABEL, daysLeft, monthMark, shortDate } from '@/utils/challenge'
import { overflowLastPage, pageFromQuery, replacePage } from '@/utils/paging'
import LoadError from '@/components/common/LoadError.vue'

const PAGE_SIZE = 12
const TABS = [
  { value: 'ONGOING', label: '진행 중' },
  { value: 'UPCOMING', label: '예정' },
  { value: 'ENDED', label: '종료' },
  { value: 'ALL', label: '전체' },
]

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const tab = computed(() => (TABS.some((t) => t.value === route.query.status) ? route.query.status : 'ONGOING'))
const page = computed(() => pageFromQuery(route.query.page))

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
    const res = await getChallenges(
      { status: tab.value === 'ALL' ? undefined : tab.value, page: page.value, size: PAGE_SIZE },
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
  router.push({ query: { status: value === 'ONGOING' ? undefined : value } })
}
function goPage(p) {
  router.push({ query: { ...route.query, page: p === 1 ? undefined : p } })
}
function periodText(c) {
  if (c.status === 'ONGOING') {
    const left = daysLeft(c.endDate)
    return left === 0 ? '오늘 마감' : `${left}일 남음`
  }
  if (c.status === 'UPCOMING') return `${shortDate(c.startDate)} 시작`
  return `${shortDate(c.endDate)} 종료`
}

watch([tab, page], load, { immediate: true })
onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <section>
    <div class="head">
      <h1>제철 챌린지</h1>
      <RouterLink v-if="auth.isAdmin" :to="{ name: 'challenge-new' }" class="button primary">챌린지 등록</RouterLink>
    </div>

    <div class="tabs" role="tablist" aria-label="챌린지 상태">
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
    <p v-else-if="data && data.items.length === 0" class="empty muted">
      {{ tab === 'ALL' ? '등록된 챌린지가 없습니다.' : `${TABS.find((t) => t.value === tab).label}인 챌린지가 없습니다.` }}
    </p>
    <template v-else-if="data">
      <ul class="grid" :class="{ 'is-stale': loading }">
        <li v-for="c in data.items" :key="c.challengeId">
          <RouterLink :to="{ name: 'challenge', params: { id: c.challengeId } }" class="card">
            <CoverImage :src="c.imageUrl" :mark="monthMark(c.startDate)" :tone="c.challengeId" class="thumb" />
            <div class="card-body">
              <span class="badge" :class="`is-${c.status.toLowerCase()}`">{{ STATUS_LABEL[c.status] }}</span>
              <strong class="title">{{ c.title }}</strong>
              <span class="muted small">{{ shortDate(c.startDate) }} ~ {{ shortDate(c.endDate) }} · {{ periodText(c) }}</span>
              <span class="small">{{ c.targetCount }}일 인증 · {{ c.participantCount }}명 참여</span>
            </div>
          </RouterLink>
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
.empty {
  padding: 2rem 0;
  text-align: center;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 0.9rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.grid.is-stale {
  opacity: 0.6;
}
.card {
  display: grid;
  height: 100%;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
}
.card:hover {
  border-color: var(--accent);
}
.thumb {
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  border: 0;
  border-bottom: 1px solid var(--line);
  font-size: 2.4rem;
}
.card-body {
  display: grid;
  gap: 0.25rem;
  padding: 0.75rem 0.9rem 0.9rem;
}
.title {
  line-height: 1.35;
}
.badge {
  justify-self: start;
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background: var(--surface-2);
  color: var(--muted);
}
.badge.is-ongoing {
  background: var(--accent);
  color: #fff;
}
.badge.is-upcoming {
  border: 1px solid var(--accent);
  color: var(--accent);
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
