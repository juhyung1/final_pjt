<script setup>
/**
 * 내 레시피북 목록 (최근 수정순, 페이지 ?page=)
 * 공개 레시피에서 담은 것은 '원본 있음' 표시
 */
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getMyRecipes } from '@/api/myRecipeApi'
import CoverImage from '@/components/common/CoverImage.vue'
import { overflowLastPage, pageFromQuery, replacePage } from '@/utils/paging'
import LoadError from '@/components/common/LoadError.vue'

const PAGE_SIZE = 20

const route = useRoute()
const router = useRouter()

const page = computed(() => pageFromQuery(route.query.page))

const data = ref(null)
const loading = ref(false)
const errorMessage = ref('')

const totalPages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.totalCount / PAGE_SIZE)) : 1))

async function load() {
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await getMyRecipes({ page: page.value, size: PAGE_SIZE })
    const last = overflowLastPage(res, page.value, PAGE_SIZE)
    if (last) return replacePage(router, route, last)
    data.value = res
  } catch (e) {
    data.value = null
    errorMessage.value = e.apiError?.message ?? '불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

function formatDate(iso) {
  return iso ? iso.slice(0, 10).replaceAll('-', '.') : ''
}
function goPage(p) {
  router.push({ query: { ...route.query, page: p === 1 ? undefined : p } })
}

watch(page, load, { immediate: true })
</script>

<template>
  <section>
    <div class="head">
      <h1>내 레시피북 <span v-if="data" class="muted count">({{ data.totalCount }})</span></h1>
      <RouterLink :to="{ name: 'my-recipe-new' }" class="button primary">새 레시피 쓰기</RouterLink>
    </div>

    <p v-if="loading && !data" class="muted">불러오는 중…</p>
    <LoadError v-else-if="errorMessage" :message="errorMessage" @retry="load" />
    <div v-else-if="data && data.totalCount === 0" class="empty">
      <p>아직 담은 레시피가 없어요.</p>
      <p class="muted">
        <RouterLink :to="{ name: 'recipes' }">레시피</RouterLink>에서 마음에 드는 레시피를 담거나, 나만의 레시피를 직접 써 보세요.
      </p>
    </div>
    <template v-else-if="data">
      <ul class="list">
        <li v-for="r in data.items" :key="r.recipeId">
          <RouterLink :to="{ name: 'my-recipe', params: { id: r.recipeId } }" class="row">
            <CoverImage :src="r.imageUrl" :name="r.title" :tone="r.recipeId" class="thumb" />
            <div class="row-body">
              <strong>{{ r.title }}</strong>
              <span class="muted small">
                {{ formatDate(r.updatedAt) }} 수정
                <template v-if="r.sourceRecipeId"> · 담은 레시피</template>
                <template v-else> · 직접 쓴 레시피</template>
              </span>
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
  margin-bottom: 1rem;
}
.count {
  font-size: 1rem;
  font-weight: normal;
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
.empty {
  padding: 2rem 1rem;
  text-align: center;
  border: 1px dashed var(--line);
  border-radius: 12px;
  background: var(--surface-2);
}
.empty p {
  margin: 0.3rem 0;
}
.list {
  display: grid;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.row {
  display: flex;
  gap: 0.85rem;
  align-items: center;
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
/* 띄어쓰기 없는 긴 제목도 카드 안에서 줄을 나눈다 */
.row-body strong {
  overflow-wrap: anywhere;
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
</style>
