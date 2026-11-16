<script setup>
/**
 * MAP-01 예시 화면 (팀원1이 이어서 구현).
 * - 첫 접속: 한국 현재 월, URL ?month= 이 유효하면 그 값 (링크 공유·뒤로 가기)
 * - 이전/다음은 12월↔1월 순환
 * - 빠르게 월을 바꿔도 마지막 선택 월의 응답만 반영 (AbortController)
 * TODO(팀원1): 카카오맵 마커(VITE_KAKAO_MAP_JS_KEY), 지역 선택 유지(?region=), 재료 상세 링크
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSeasons } from '@/api/seasonApi'
import { currentKstMonth, parseMonth, shiftMonth } from '@/utils/month'

const route = useRoute()
const router = useRouter()

const month = computed(() => parseMonth(route.query.month) ?? currentKstMonth())
const ingredients = ref([])
const loading = ref(false)
const errorMessage = ref('')

// 지역별 마커 데이터: regionId 하나에 품목 여러 개
const markers = computed(() => {
  const byRegion = new Map()
  for (const ing of ingredients.value) {
    for (const r of ing.regions) {
      if (!byRegion.has(r.regionId)) byRegion.set(r.regionId, { ...r, items: [] })
      byRegion.get(r.regionId).items.push(ing.name)
    }
  }
  return [...byRegion.values()]
})

let controller = null

async function load(m) {
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  errorMessage.value = ''
  try {
    const data = await getSeasons(m, { signal: controller.signal })
    ingredients.value = data.ingredients
  } catch (e) {
    if (e.code === 'ERR_CANCELED') return
    ingredients.value = []
    errorMessage.value = e.apiError?.message ?? '불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

function go(delta) {
  router.push({ query: { ...route.query, month: shiftMonth(month.value, delta) } })
}
function pick(e) {
  router.push({ query: { ...route.query, month: Number(e.target.value) } })
}

watch(month, load, { immediate: true })
onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <section>
    <div class="toolbar">
      <h1>{{ month }}월의 식재료와 대표 산지</h1>
      <div class="month-nav">
        <button type="button" aria-label="이전 달" @click="go(-1)">‹</button>
        <select :value="month" aria-label="월 선택" @change="pick">
          <option v-for="m in 12" :key="m" :value="m">{{ m }}월</option>
        </select>
        <button type="button" aria-label="다음 달" @click="go(1)">›</button>
      </div>
    </div>

    <div class="layout">
      <div class="map-placeholder" role="img" aria-label="지도 영역">
        <p><strong>지도 영역</strong> (카카오맵 연동 예정)</p>
        <ul class="marker-list">
          <li v-for="mk in markers" :key="mk.regionId">
            📍 {{ mk.sido }} {{ mk.sigungu }} — {{ mk.items.join(', ') }}
          </li>
        </ul>
        <p v-if="!loading && markers.length === 0" class="muted">이 달에는 산지가 확인된 재료가 없습니다.</p>
      </div>

      <div class="list">
        <h2>전국 목록 <span class="muted">({{ ingredients.length }})</span></h2>
        <p v-if="loading" class="muted">불러오는 중…</p>
        <p v-else-if="errorMessage" class="error">{{ errorMessage }}</p>
        <p v-else-if="ingredients.length === 0" class="muted">{{ month }}월에 소개된 식재료가 없습니다.</p>
        <ul v-else class="cards">
          <li v-for="ing in ingredients" :key="ing.ingredientId" class="card">
            <RouterLink :to="{ name: 'ingredient', params: { id: ing.ingredientId } }">{{ ing.name }}</RouterLink>
            <span class="muted">{{ ing.category }}</span>
            <span class="muted">{{ ing.regions.length ? `산지 ${ing.regions.length}곳` : '산지 미확인' }}</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.month-nav {
  display: flex;
  gap: 0.5rem;
}
.layout {
  display: grid;
  grid-template-columns: 3fr 2fr;
  gap: 1.25rem;
  margin-top: 1rem;
}
@media (max-width: 760px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
.map-placeholder {
  min-height: 360px;
  padding: 1rem;
  border: 1px dashed var(--line);
  border-radius: 12px;
  background: var(--surface-2);
}
.marker-list {
  padding-left: 0;
  list-style: none;
}
.cards {
  display: grid;
  gap: 0.5rem;
  padding: 0;
  list-style: none;
}
.card {
  display: flex;
  gap: 0.75rem;
  align-items: baseline;
  padding: 0.75rem 1rem;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
}
</style>
