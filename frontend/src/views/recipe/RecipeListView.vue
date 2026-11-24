<script setup>
/**
 * REC-01 레시피 목록·보유 재료 기반 추천
 * - URL 쿼리: ingredientId(재료 상세에서 진입), q(제목 검색), page — 링크 공유·뒤로 가기 유지
 * - 보유 재료는 owned store(브라우저 저장). 바꾸면 1페이지부터 다시 조회
 * - 서버 정렬: 매핑 완료 레시피를 부족 재료 수 오름차순 → 매핑 불완전 레시피
 * - 로그인 + 알레르기 설정 시 포함·확인 필요 레시피는 제외되고 제외 수를 안내
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { searchRecipes } from '@/api/recipeApi'
import { getIngredient } from '@/api/ingredientApi'
import OwnedIngredientPicker from '@/components/recipe/OwnedIngredientPicker.vue'
import { useAuthStore } from '@/stores/auth'
import { useOwnedStore } from '@/stores/owned'
import CoverImage from '@/components/common/CoverImage.vue'
import { overflowLastPage, pageFromQuery, replacePage } from '@/utils/paging'
import LoadError from '@/components/common/LoadError.vue'

const PAGE_SIZE = 24 // 2칸·3칸 모두 줄이 딱 맞게

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const owned = useOwnedStore()

function positiveInt(v) {
  const n = Number(v)
  return Number.isInteger(n) && n > 0 ? n : null
}

const ingredientId = computed(() => positiveInt(route.query.ingredientId))
const q = computed(() => (typeof route.query.q === 'string' ? route.query.q.trim() : ''))
const page = computed(() => pageFromQuery(route.query.page))

const keywordInput = ref(q.value)
watch(q, (v) => (keywordInput.value = v))

const result = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const ingredientName = ref('')

const totalPages = computed(() => (result.value ? Math.max(1, Math.ceil(result.value.totalCount / PAGE_SIZE)) : 1))
const allExcluded = computed(() => result.value && result.value.items.length === 0 && result.value.excludedCount > 0)

let controller = null

async function load() {
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await searchRecipes(
      { ingredientId: ingredientId.value, q: q.value, ownedIds: owned.ids, page: page.value, size: PAGE_SIZE },
      { signal: controller.signal },
    )
    const last = overflowLastPage(res, page.value, PAGE_SIZE)
    if (last) return replacePage(router, route, last)
    result.value = res
  } catch (e) {
    if (e.code === 'ERR_CANCELED') return
    result.value = null
    errorMessage.value = e.apiError?.message ?? '레시피를 불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

// 재료로 들어온 경우 제목에 재료명을 보여 준다
watch(
  ingredientId,
  async (id) => {
    ingredientName.value = ''
    if (!id) return
    try {
      ingredientName.value = (await getIngredient(id)).name
    } catch {
      ingredientName.value = ''
    }
  },
  { immediate: true },
)

watch([ingredientId, q, page, () => owned.ids.join(','), () => auth.user?.userId], load, { immediate: true })

// 보유 재료를 바꾸면 순위가 달라지므로 1페이지로
watch(
  () => owned.ids.join(','),
  () => {
    if (page.value !== 1) router.replace({ query: { ...route.query, page: undefined } })
  },
)

function submitSearch() {
  const next = keywordInput.value.trim()
  router.push({ query: { ...route.query, q: next || undefined, page: undefined } })
}
function clearIngredient() {
  const { ingredientId: _drop, ...rest } = route.query
  router.push({ query: { ...rest, page: undefined } })
}
function goPage(p) {
  router.push({ query: { ...route.query, page: p === 1 ? undefined : p } })
}

onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <section>
    <h1>
      <template v-if="ingredientId">{{ ingredientName || '선택한 재료' }}로 만드는 레시피</template>
      <template v-else-if="q">‘{{ q }}’ 레시피 검색</template>
      <template v-else>레시피</template>
    </h1>

    <div class="controls">
      <OwnedIngredientPicker />

      <form class="search" role="search" @submit.prevent="submitSearch">
        <label for="recipe-q" class="label">레시피 이름</label>
        <div class="search-row">
          <input id="recipe-q" v-model="keywordInput" type="search" maxlength="50" placeholder="예: 전, 조림" />
          <button type="submit">검색</button>
        </div>
        <p v-if="ingredientId" class="muted small">
          {{ ingredientName || '선택한 재료' }}가 들어간 레시피만 보는 중 ·
          <button type="button" class="link-button underline" @click="clearIngredient">전체 레시피 보기</button>
        </p>
      </form>
    </div>

    <div v-if="result" class="allergy-bar" :class="{ 'is-applied': result.allergyFilter === 'APPLIED' }" role="status">
      <template v-if="result.allergyFilter === 'APPLIED'">
        알레르기 필터 적용 중
        <span v-if="result.excludedCount">· 포함되거나 확인이 필요한 레시피 {{ result.excludedCount }}개를 뺐습니다</span>
        <span class="muted small"> (시판 제품 기준이라 제품마다 다를 수 있어요)</span>
      </template>
      <template v-else-if="auth.isLoggedIn">
        알레르기를 설정하면 맞지 않는 레시피를 걸러 드려요.
        <RouterLink :to="{ name: 'me' }">알레르기 설정</RouterLink>
      </template>
      <template v-else>
        <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }">로그인</RouterLink>
        하면 내 알레르기에 맞지 않는 레시피를 걸러 드려요.
      </template>
    </div>

    <p v-if="loading && !result" class="muted">불러오는 중…</p>
    <LoadError v-else-if="errorMessage" :message="errorMessage" @retry="load" />
    <template v-else-if="result">
      <p v-if="allExcluded" class="muted">
        조건에 맞는 레시피가 모두 알레르기 필터로 제외됐습니다. 재료나 검색어를 바꿔 보세요.
      </p>
      <p v-else-if="result.items.length === 0" class="muted">조건에 맞는 레시피가 없습니다.</p>

      <template v-else>
        <p class="muted small count">
          {{ result.totalCount }}개
          <template v-if="owned.items.length">· 부족한 재료가 적은 순</template>
          <span class="muted"> · 물·소금·후추·식용유·얼음은 집에 있다고 보고 빼고 셌어요</span>
          <span v-if="loading"> · 갱신 중…</span>
        </p>
        <ul class="list" :class="{ 'is-stale': loading }">
          <li v-for="r in result.items" :key="r.recipeId">
            <RouterLink :to="{ name: 'recipe', params: { id: r.recipeId } }" class="row">
              <CoverImage :src="r.imageUrl" :name="r.title" :tone="r.recipeId" class="thumb" />
              <div class="row-body">
                <strong>{{ r.title }}</strong>
                <template v-if="!r.mappingComplete">
                  <span class="muted small">일부 재료를 확인할 수 없어 부족 재료를 계산하지 않았어요</span>
                </template>
                <template v-else-if="owned.items.length">
                  <span v-if="r.missingCount === 0" class="ok small">가진 재료로 바로 만들 수 있어요</span>
                  <span v-else class="small clamp" :title="r.missingIngredients.join(', ')">
                    <span class="missing-count">{{ r.missingCount }}개 부족</span>
                    <span class="muted"> · {{ r.missingIngredients.join(', ') }}</span>
                  </span>
                </template>
                <span v-else class="muted small">필요 재료 {{ r.missingCount }}가지</span>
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
    </template>

    <footer class="sources muted small">
      레시피 출처: <a href="https://www.data.go.kr/data/15168024/openapi.do" target="_blank" rel="noopener">농촌진흥청 이달의 식재료</a>
    </footer>
  </section>
</template>

<style scoped>
.controls {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.25rem;
  align-items: start;
  margin: 1rem 0;
  padding: 1rem;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--surface);
}
.controls > * {
  min-width: 0; /* 그리드 칸이 입력칸 폭만큼 늘어나 화면 밖으로 나가지 않게 */
}
@media (max-width: 760px) {
  .controls {
    grid-template-columns: 1fr;
  }
}
.search {
  display: grid;
  gap: 0.4rem;
}
.label {
  font-weight: 600;
  font-size: 0.9rem;
}
.search-row {
  display: flex;
  gap: 0.5rem;
}
.search-row input {
  flex: 1;
  min-width: 0;
}
.underline {
  color: var(--accent);
  text-decoration: underline;
  font-size: inherit;
}
.allergy-bar {
  margin-bottom: 0.75rem;
  padding: 0.6rem 0.9rem;
  border-radius: 8px;
  background: var(--surface-2);
  font-size: 0.9rem;
}
.allergy-bar.is-applied {
  border: 1px solid var(--accent);
}
.count {
  margin: 0 0 0.5rem;
}
/* 넓은 화면은 2~3칸, 휴대폰은 한 칸 */
.list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.list.is-stale {
  opacity: 0.6;
}
.row {
  display: flex;
  gap: 0.85rem;
  align-items: center;
  height: 100%;
  padding: 0.6rem;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
}
.row:hover {
  border-color: var(--accent);
}
.thumb {
  flex: none;
  width: 88px;
  height: 66px;
  object-fit: cover;
  border-radius: 6px;
  font-size: 1.9rem;
}
.row-body {
  display: grid;
  gap: 0.15rem;
  min-width: 0;
}
.row-body strong {
  line-height: 1.35;
  overflow-wrap: anywhere;
}
/* 부족한 재료가 길면 두 줄까지만 (칸 높이가 들쭉날쭉하지 않게) */
.row-body .clamp {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
}
.missing-count {
  color: var(--danger);
  font-weight: 600;
}
.ok {
  color: var(--accent);
  font-weight: 600;
}
.small {
  font-size: 0.8rem;
}
.pager {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 0.75rem;
  margin-top: 1rem;
}
.sources {
  margin-top: 1.5rem;
}
</style>
