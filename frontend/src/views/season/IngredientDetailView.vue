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
import { hasImage, markBroken } from '@/utils/image'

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

    <div v-else-if="errorMessage" class="state">
      <p class="error">{{ notFound ? '없는 재료입니다.' : errorMessage }}</p>
      <RouterLink :to="{ name: 'map' }">제철 지도로 돌아가기</RouterLink>
    </div>

    <template v-else-if="item">
      <header class="hero">
        <img v-if="hasImage(item.imageUrl)" :src="item.imageUrl" @error="markBroken(item.imageUrl)" :alt="item.name" class="hero-img" loading="lazy" />
        <div v-else class="hero-img cover-mark" aria-hidden="true">{{ item.name.slice(0, 1) }}</div>
        <div class="hero-body">
          <p v-if="item.category" class="muted">{{ item.category }}</p>
          <h1>{{ item.name }}</h1>
          <div class="months" aria-label="제철 월">
            <template v-if="item.monthSources.length">
              <RouterLink
                v-for="m in item.monthSources"
                :key="m.month"
                :to="{ name: 'map', query: { month: m.month } }"
                class="chip"
              >
                {{ m.month }}월
              </RouterLink>
            </template>
            <span v-else class="muted">제철 정보 없음</span>
          </div>
          <p v-if="item.monthSources[0]?.sourceUrl" class="muted small">
            제철 근거:
            <a :href="item.monthSources[0].sourceUrl" target="_blank" rel="noopener">공공데이터 원문</a>
          </p>
        </div>
      </header>

      <div v-if="paragraphs.length" class="block">
        <h2>소개</h2>
        <p v-for="(p, i) in paragraphs" :key="i" class="para">{{ p }}</p>
      </div>

      <div class="block">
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

      <div class="block">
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
              <img v-if="hasImage(r.imageUrl)" :src="r.imageUrl" @error="markBroken(r.imageUrl)" :alt="''" loading="lazy" />
              <div v-else class="img-empty" aria-hidden="true">🍽</div>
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
.state {
  display: grid;
  gap: 0.5rem;
}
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
.months {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0.5rem 0;
}
.chip {
  padding: 0.15rem 0.6rem;
  border: 1px solid var(--accent);
  border-radius: 999px;
  font-size: 0.85rem;
  text-decoration: none;
}
.chip:hover {
  background: var(--accent);
  color: #fff;
}
.small {
  font-size: 0.8rem;
}
.block {
  margin-top: 1.75rem;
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
.recipe-card img,
.img-empty {
  width: 100%;
  aspect-ratio: 4 / 3;
  object-fit: cover;
  border-radius: 6px;
  background: var(--surface-2);
}
.img-empty {
  display: grid;
  place-items: center;
  font-size: 1.6rem;
}
.plain {
  margin: 0;
  padding-left: 1.1rem;
}
</style>
