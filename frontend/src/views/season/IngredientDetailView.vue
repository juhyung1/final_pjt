<script setup>
/**
 * MAP-03 식재료 상세
 * - 제철 월(근거 링크), 대표 산지 지도/목록, 이 재료를 쓰는 레시피, 진행·예정 챌린지
 * - 설명 원문은 '■'로 문단이 나뉘어 있어 문단 단위로 보여 준다
 * - 산지가 없는 재료는 지도 없이 '산지 미확인' 안내
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getIngredient } from '@/api/ingredientApi'
import SeasonKakaoMap from '@/components/season/SeasonKakaoMap.vue'
import CoverImage from '@/components/common/CoverImage.vue'
import LoadError from '@/components/common/LoadError.vue'
import { currentKstMonth } from '@/utils/month'

const route = useRoute()

const item = ref(null)
const loading = ref(false)
const errorMessage = ref('')
const notFound = ref(false)
const mapUnavailable = ref('')
const selectedRegionId = ref(null)

const paragraphs = computed(() =>
  (item.value?.description ?? '')
    .split('■')
    .map((s) => s.trim())
    .filter(Boolean),
)

// 표지 옆 12달 띠: 제철인 달은 그 달 지도로 가는 링크, 이번 달은 따로 표시
const thisMonth = currentKstMonth()
const monthCells = computed(() => {
  const season = new Set((item.value?.monthSources ?? []).map((m) => m.month))
  return Array.from({ length: 12 }, (_, i) => ({ month: i + 1, inSeason: season.has(i + 1), now: i + 1 === thisMonth }))
})
const seasonText = computed(() => {
  const months = (item.value?.monthSources ?? []).map((m) => `${m.month}월`)
  return months.length ? `${months.join('·')}이 제철` : ''
})

const regionsBlock = ref(null)
const recipesBlock = ref(null)
function scrollToBlock(el) {
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const markers = computed(() =>
  (item.value?.regions ?? []).map((r) => ({ ...r, items: [`${r.sigungu}`] })),
)

let controller = null

async function load(id) {
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  errorMessage.value = ''
  notFound.value = false
  selectedRegionId.value = null
  try {
    item.value = await getIngredient(id, { signal: controller.signal })
  } catch (e) {
    if (e.code === 'ERR_CANCELED') return
    item.value = null
    notFound.value = e.apiError?.status === 404
    errorMessage.value = e.apiError?.message ?? '불러오지 못했습니다.'
  } finally {
    loading.value = false
  }
}

function toggleRegion(id) {
  selectedRegionId.value = selectedRegionId.value === id ? null : id
}

watch(() => route.params.id, (id) => id && load(id), { immediate: true })
onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <section>
    <p v-if="loading" class="muted">불러오는 중…</p>

    <LoadError
      v-else-if="errorMessage"
      :message="notFound ? '없는 재료입니다.' : errorMessage"
      :retry="!notFound"
      @retry="load(route.params.id)"
    >
      <RouterLink :to="{ name: 'map' }">제철 지도로 돌아가기</RouterLink>
    </LoadError>

    <template v-else-if="item">
      <header class="hero">
        <CoverImage :src="item.imageUrl" :name="item.name" :tone="item.ingredientId" :alt="item.name" class="hero-img" />
        <div class="hero-body">
          <p v-if="item.category" class="muted">{{ item.category }}</p>
          <h1>{{ item.name }}</h1>

          <div class="season">
            <p class="season-head">
              <strong>제철</strong>
              <span v-if="seasonText" class="muted">{{ seasonText }}</span>
              <span v-else class="muted">제철 정보 없음</span>
            </p>
            <!-- 12달 띠: 제철 달을 누르면 그 달 지도 -->
            <ol class="months" aria-label="제철 달">
              <li v-for="c in monthCells" :key="c.month" :class="{ 'is-season': c.inSeason, 'is-now': c.now }">
                <RouterLink
                  v-if="c.inSeason"
                  :to="{ name: 'map', query: { month: c.month } }"
                  :title="`${c.month}월 제철 지도`"
                >
                  {{ c.month }}
                </RouterLink>
                <span v-else :aria-label="`${c.month}월`">{{ c.month }}</span>
              </li>
            </ol>
            <p class="muted small legend">
              <span class="dot" aria-hidden="true"></span> 이번 달({{ thisMonth }}월)
              <template v-if="item.monthSources[0]?.sourceUrl">
                · 제철 근거
                <a :href="item.monthSources[0].sourceUrl" target="_blank" rel="noopener">공공데이터 원문</a>
              </template>
            </p>
          </div>

          <p class="facts">
            <button type="button" class="link-button" @click="scrollToBlock(regionsBlock)">
              📍 대표 산지 <strong>{{ item.regions.length }}</strong>곳
            </button>
            <button type="button" class="link-button" @click="scrollToBlock(recipesBlock)">
              🍽 레시피 <strong>{{ item.recipes.length }}</strong>개
            </button>
          </p>
        </div>
      </header>

      <div v-if="paragraphs.length" class="block">
        <h2>소개</h2>
        <p v-for="(p, i) in paragraphs" :key="i" class="para">{{ p }}</p>
      </div>

      <div ref="regionsBlock" class="block">
        <h2>대표 산지 <span class="muted">({{ item.regions.length }})</span></h2>
        <p v-if="item.regions.length === 0" class="muted">근거가 확인된 산지가 없습니다.</p>
        <div v-else class="region-layout">
          <div v-if="!mapUnavailable" class="map-box">
            <SeasonKakaoMap
              :markers="markers"
              :selected-region-id="selectedRegionId"
              @select="toggleRegion"
              @unavailable="mapUnavailable = $event"
            />
          </div>
          <ul class="region-list">
            <li v-for="r in item.regions" :key="r.regionId" :class="{ 'is-selected': r.regionId === selectedRegionId }">
              <button type="button" class="link-button" @click="toggleRegion(r.regionId)">
                📍 {{ r.sido }} {{ r.sigungu }}
              </button>
              <a :href="r.sourceUrl" target="_blank" rel="noopener" class="muted small">근거</a>
            </li>
          </ul>
        </div>
      </div>

      <div ref="recipesBlock" class="block">
        <div class="block-head">
          <h2>이 재료로 만드는 레시피</h2>
          <RouterLink v-if="item.recipes.length" :to="{ name: 'recipes', query: { ingredientId: item.ingredientId } }">
            보유 재료로 추천받기 →
          </RouterLink>
        </div>
        <p v-if="item.recipes.length === 0" class="muted">이 재료를 쓰는 레시피가 아직 없습니다.</p>
        <ul v-else class="recipe-grid">
          <li v-for="r in item.recipes" :key="r.recipeId">
            <RouterLink :to="{ name: 'recipe', params: { id: r.recipeId } }" class="recipe-card">
              <CoverImage :src="r.imageUrl" :name="r.title" :tone="r.recipeId" class="thumb" />
              <span>{{ r.title }}</span>
            </RouterLink>
          </li>
        </ul>
      </div>

      <div v-if="item.challenges.length" class="block">
        <h2>함께하는 챌린지</h2>
        <ul class="plain">
          <li v-for="c in item.challenges" :key="c.challengeId">
            <RouterLink :to="{ name: 'challenge', params: { id: c.challengeId } }">{{ c.title }}</RouterLink>
            <span class="muted small"> ~ {{ c.endDate }}</span>
          </li>
        </ul>
      </div>
    </template>
  </section>
</template>

<style scoped>
.hero {
  display: flex;
  flex-wrap: wrap;
  gap: 1.25rem;
  align-items: flex-start;
}
.hero-img {
  width: 220px;
  max-width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: 12px;
  border: 1px solid var(--line);
}
.hero-body {
  flex: 1;
  min-width: 220px;
}
.hero-body p {
  margin: 0;
}
/* 제철 12달 띠 */
.season {
  margin-top: 0.85rem;
  max-width: 560px;
}
.season .season-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.5rem;
  margin-bottom: 0.4rem;
  font-size: 0.9rem;
}
.months {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 3px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.months li {
  position: relative;
}
.months a,
.months span {
  display: grid;
  place-items: center;
  height: 34px;
  border-radius: 6px;
  font-size: 0.8rem;
  text-decoration: none;
}
.months span {
  background: var(--surface-2);
  color: var(--muted);
}
.months .is-season a {
  background: var(--accent);
  color: #fff;
  font-weight: 700;
}
.months .is-season a:hover {
  background: var(--accent-strong);
}
/* 이번 달: 칸 아래 감색 점 */
.months .is-now::after,
.legend .dot {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--point);
}
.months .is-now::after {
  position: absolute;
  left: 50%;
  bottom: -9px;
  transform: translateX(-50%);
}
.season .legend {
  margin-top: 0.7rem;
}
.legend .dot {
  vertical-align: middle;
}
.hero-body .facts {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.25rem;
  margin-top: 0.85rem;
  font-size: 0.9rem;
}
.facts strong {
  color: var(--accent-strong);
}
.small {
  font-size: 0.8rem;
}
.block {
  margin-top: 1.75rem;
  scroll-margin-top: 90px; /* 위쪽 고정 헤더에 가리지 않게 */
}
.block-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem;
}
.para {
  margin: 0.4rem 0;
  max-width: 72ch;
}
.region-layout {
  display: grid;
  grid-template-columns: 3fr 2fr;
  gap: 1rem;
}
@media (max-width: 760px) {
  .region-layout {
    grid-template-columns: 1fr;
  }
}
.map-box {
  height: 320px;
}
.map-box :deep(.kakao-map) {
  min-height: 320px;
}
.region-list {
  display: grid;
  gap: 0.25rem;
  align-content: start;
  margin: 0;
  padding: 0;
  list-style: none;
}
.region-list li {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.35rem 0.6rem;
  border: 1px solid transparent;
  border-radius: 8px;
}
.region-list li.is-selected {
  border-color: var(--accent);
  background: var(--surface);
}
.recipe-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 0.75rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.recipe-card {
  display: grid;
  gap: 0.4rem;
  height: 100%;
  padding: 0.5rem;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
  font-size: 0.9rem;
}
.recipe-card:hover {
  border-color: var(--accent);
}
.thumb {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: 6px;
  font-size: 2.6rem;
}
.plain {
  margin: 0;
  padding-left: 1.1rem;
}
</style>
