<script setup>
/**
 * MAP-01·02 제철 지도
 * - 첫 접속: 한국 현재 월, URL ?month= 이 유효하면 그 값 (링크 공유·뒤로 가기)
 * - 이전/다음은 12월↔1월 순환
 * - 빠르게 월을 바꿔도 마지막 선택 월의 응답만 반영 (AbortController)
 * - 지역 핀 선택은 ?region= 으로 유지: 월을 바꿔도 그 지역을 계속 본다. '전국 보기'로 해제
 * - 카카오맵 키가 없거나 SDK를 못 불러오면 지역 목록으로 대체
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getSeasons } from '@/api/seasonApi'
import SeasonKakaoMap from '@/components/season/SeasonKakaoMap.vue'
import { KAKAO_MAP_ERROR } from '@/utils/kakaoMap'
import { currentKstMonth, parseMonth, seasonLabel, shiftMonth } from '@/utils/month'
import LoadError from '@/components/common/LoadError.vue'

const route = useRoute()
const router = useRouter()

const month = computed(() => parseMonth(route.query.month) ?? currentKstMonth())
const regionId = computed(() => {
  const n = Number(route.query.region)
  return Number.isInteger(n) && n > 0 ? n : null
})

const ingredients = ref([])
const loading = ref(false)
const errorMessage = ref('')
const mapUnavailable = ref('') // '' = 지도 사용 가능, 그 외 KAKAO_MAP_ERROR 값

// 지역별 핀 데이터: regionId 하나에 품목 여러 개
const markers = computed(() => {
  const byRegion = new Map()
  for (const ing of ingredients.value) {
    for (const r of ing.regions) {
      if (!byRegion.has(r.regionId)) byRegion.set(r.regionId, { ...r, items: [] })
      byRegion.get(r.regionId).items.push(ing.name)
    }
  }
  return [...byRegion.values()].sort((a, b) => a.sido.localeCompare(b.sido) || a.sigungu.localeCompare(b.sigungu))
})

// 선택 지역 이름: 이번 달 핀에 없더라도(그 달엔 산지 재료가 없음) 마지막으로 본 이름을 유지
const lastRegion = ref(null)
const selectedMarker = computed(() => markers.value.find((m) => m.regionId === regionId.value) ?? null)
watch(selectedMarker, (m) => {
  if (m) lastRegion.value = { regionId: m.regionId, sido: m.sido, sigungu: m.sigungu }
})
const selectedRegion = computed(() => {
  if (regionId.value == null) return null
  return selectedMarker.value ?? (lastRegion.value?.regionId === regionId.value ? lastRegion.value : null)
})

const visibleIngredients = computed(() => {
  if (regionId.value == null) return ingredients.value
  return ingredients.value.filter((ing) => ing.regions.some((r) => r.regionId === regionId.value))
})

// 목록: 산지 근거가 있는 재료는 카드로, 없는 재료(전국 보기일 때만)는 아래에 작게
const regionedIngredients = computed(() => visibleIngredients.value.filter((ing) => ing.regions.length > 0))
const otherIngredients = computed(() =>
  regionId.value == null ? ingredients.value.filter((ing) => ing.regions.length === 0) : [],
)

function regionSourceOf(ing) {
  return ing.regions.find((r) => r.regionId === regionId.value)?.sourceUrl
}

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
function selectRegion(id) {
  router.push({ query: { ...route.query, region: id === regionId.value ? undefined : id } })
}
function showAll() {
  const { region, ...rest } = route.query
  router.push({ query: rest })
}

watch(month, load, { immediate: true })
onBeforeUnmount(() => controller?.abort())
</script>

<template>
  <section>
    <div class="hero">
      <div class="hero-text">
        <p class="eyebrow">{{ seasonLabel(month) }} · {{ month }}월</p>
        <h1>{{ month }}월의 제철 식재료와 대표 산지</h1>
        <p class="lead muted">지도에서 산지를 누르면 그 지역의 제철 재료만 모아 볼 수 있어요.</p>
      </div>
      <div class="month-nav" role="group" aria-label="월 이동">
        <button type="button" aria-label="이전 달" @click="go(-1)">‹</button>
        <select :value="month" aria-label="월 선택" @change="pick">
          <option v-for="m in 12" :key="m" :value="m">{{ m }}월</option>
        </select>
        <button type="button" aria-label="다음 달" @click="go(1)">›</button>
      </div>
    </div>

    <div class="layout">
      <div class="map-area">
        <SeasonKakaoMap
          v-if="!mapUnavailable"
          :markers="markers"
          :selected-region-id="regionId"
          @select="selectRegion"
          @unavailable="mapUnavailable = $event"
        />

        <div v-else class="map-fallback">
          <p class="muted">
            <template v-if="mapUnavailable === KAKAO_MAP_ERROR.NO_KEY">
              카카오맵 키(<code>VITE_KAKAO_MAP_JS_KEY</code>)가 없어 산지를 목록으로 보여 줍니다.
            </template>
            <template v-else>지도를 불러오지 못해 산지를 목록으로 보여 줍니다.</template>
          </p>
          <ul class="region-list">
            <li v-for="mk in markers" :key="mk.regionId">
              <button
                type="button"
                class="region-btn"
                :class="{ 'is-selected': mk.regionId === regionId }"
                :aria-pressed="mk.regionId === regionId"
                @click="selectRegion(mk.regionId)"
              >
                📍 {{ mk.sido }} {{ mk.sigungu }} <span class="muted">— {{ mk.items.join(', ') }}</span>
              </button>
            </li>
          </ul>
        </div>

        <p v-if="!loading && !errorMessage && markers.length === 0" class="muted">이 달에는 산지가 확인된 재료가 없습니다. 오른쪽 전국 목록을 확인하세요.</p>
      </div>

      <div class="list">
        <div class="list-head">
          <h2>
            <template v-if="regionId">{{ selectedRegion ? `${selectedRegion.sido} ${selectedRegion.sigungu}` : '선택한 지역' }}</template>
            <template v-else>전국 목록</template>
            <span v-if="!loading && !errorMessage" class="muted">({{ visibleIngredients.length }})</span>
          </h2>
          <button v-if="regionId" type="button" @click="showAll">전국 보기</button>
        </div>

        <p v-if="loading" class="muted">불러오는 중…</p>
        <LoadError v-else-if="errorMessage" :message="errorMessage" @retry="load(month)" />
        <p v-else-if="ingredients.length === 0" class="muted">{{ month }}월에 소개된 식재료가 없습니다.</p>
        <p v-else-if="visibleIngredients.length === 0" class="muted">
          이 지역은 {{ month }}월에 산지 근거가 있는 재료가 없습니다.
        </p>
        <template v-else>
          <ul v-if="regionedIngredients.length" class="cards">
            <li v-for="ing in regionedIngredients" :key="ing.ingredientId" class="card">
              <RouterLink :to="{ name: 'ingredient', params: { id: ing.ingredientId } }">{{ ing.name }}</RouterLink>
              <span v-if="ing.category" class="muted">{{ ing.category }}</span>
              <a v-if="regionId && regionSourceOf(ing)" :href="regionSourceOf(ing)" target="_blank" rel="noopener" class="muted">
                산지 근거
              </a>
              <span v-else-if="!regionId" class="where">📍 산지 {{ ing.regions.length }}곳</span>
            </li>
          </ul>
          <!-- 산지 근거를 못 찾은 재료는 카드 대신 작게: 회색 '산지 미확인'이 반복돼 비어 보이던 것 -->
          <div v-if="otherIngredients.length" class="others">
            <h3>{{ regionedIngredients.length ? `그 밖의 ${month}월 제철 재료` : `${month}월 제철 재료` }}</h3>
            <ul class="chips">
              <li v-for="ing in otherIngredients" :key="ing.ingredientId">
                <RouterLink :to="{ name: 'ingredient', params: { id: ing.ingredientId } }" class="chip">{{ ing.name }}</RouterLink>
              </li>
            </ul>
            <p class="muted small">산지 근거를 아직 찾지 못해 지도에는 없는 재료예요.</p>
          </div>
        </template>
      </div>
    </div>

    <footer class="sources muted">
      출처: 제철·레시피
      <a href="https://www.data.go.kr/data/15168024/openapi.do" target="_blank" rel="noopener">농촌진흥청 이달의 식재료</a>,
      <a href="https://www.data.go.kr/data/15151241/fileData.do" target="_blank" rel="noopener">제철농식품 정보</a> ·
      산지 <a href="https://www.data.go.kr/data/3055334/fileData.do" target="_blank" rel="noopener">지리적표시 등록</a>,
      <a href="https://www.data.go.kr/data/15151063/fileData.do" target="_blank" rel="noopener">채소류 주산지 통계</a>,
      <a href="https://www.forest.go.kr/kfsweb/cop/bbs/selectBoardList.do?bbsId=BBSMSTR_1068&amp;mn=AR01_05_01_04" target="_blank" rel="noopener">산림청 임산물 지리적표시</a>,
      <a href="https://agri.jeju.go.kr/jeju/local/status.htm" target="_blank" rel="noopener">제주 감귤 생산현황</a> ·
      좌표 통계청 SGIS 행정경계 가공(<a href="https://github.com/vuski/admdongkor" target="_blank" rel="noopener">vuski/admdongkor</a>, CC BY 4.0)
    </footer>
  </section>
</template>

<style scoped>
.hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem;
}
.hero h1 {
  margin: 0.2rem 0 0.25rem;
  font-size: clamp(1.6rem, 3vw, 2.2rem);
}
.lead {
  margin: 0;
}
.month-nav {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.25rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  box-shadow: var(--shadow);
}
.month-nav button {
  width: 2.2rem;
  height: 2.2rem;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: none;
  font-size: 1.2rem;
  line-height: 1;
}
.month-nav select {
  border: none;
  background: none;
  font-weight: 700;
  font-family: var(--font-serif);
  font-size: 1.05rem;
  cursor: pointer;
}
.layout {
  display: grid;
  grid-template-columns: 3fr 2fr;
  align-items: start;
  gap: 1.5rem;
  margin-top: 1.5rem;
}
.map-area :deep(.kakao-map) {
  height: 560px;
  min-height: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
}
@media (max-width: 760px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
.map-area {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.map-fallback {
  min-height: 420px;
  padding: 1rem 1.25rem;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius);
  background: var(--surface-2);
}
.region-list {
  display: grid;
  gap: 0.25rem;
  padding: 0;
  list-style: none;
}
.region-btn {
  width: 100%;
  padding: 0.4rem 0.6rem;
  border: 1px solid transparent;
  border-radius: 8px;
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.region-btn:hover,
.region-btn.is-selected {
  border-color: var(--accent);
  background: var(--surface);
}
.list {
  align-self: start;
  padding: 1rem 1.1rem 1.1rem;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}
.list-head h2 {
  margin: 0.25rem 0 0.5rem;
}
.list-head h2 .muted {
  font-family: var(--font-sans);
  font-size: 0.9rem;
  font-weight: 500;
}
.list-head button {
  padding: 0.3rem 0.8rem;
  border-radius: 999px;
  font-size: 0.85rem;
}
.cards {
  display: grid;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.card {
  position: relative;
  display: flex;
  gap: 0.75rem;
  align-items: baseline;
  padding: 0.7rem 0.9rem;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--bg);
  transition: border-color 0.15s, background-color 0.15s, transform 0.15s;
}
.card:hover {
  border-color: var(--accent);
  background: var(--surface);
  transform: translateX(2px);
}
.card > a:first-child {
  color: var(--text);
  font-weight: 700;
  text-decoration: none;
}
.card > a:first-child::after {
  /* 카드 전체를 눌러도 재료 상세로 */
  content: '';
  position: absolute;
  inset: 0;
}
.card > span,
.card > a:not(:first-child) {
  font-size: 0.85rem;
}
.card > a:not(:first-child) {
  position: relative;
  z-index: 1;
}
.card > span:first-of-type {
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-size: 0.75rem;
}
.card > :last-child {
  margin-left: auto;
}
.card > .where {
  color: var(--accent);
  font-weight: 600;
  white-space: nowrap;
}
.others {
  margin-top: 1rem;
  padding-top: 0.85rem;
  border-top: 1px dashed var(--line-strong);
}
.others h3 {
  margin: 0 0 0.5rem;
  font-family: var(--font-sans);
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--muted);
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.chip {
  display: inline-block;
  padding: 0.2rem 0.7rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--bg);
  color: var(--text);
  font-size: 0.85rem;
  text-decoration: none;
}
.chip:hover {
  border-color: var(--accent);
  color: var(--accent);
}
.others p {
  margin: 0.5rem 0 0;
  font-size: 0.75rem;
}
.sources {
  margin-top: 2rem;
  padding-top: 1rem;
  border-top: 1px solid var(--line);
  font-size: 0.8rem;
}
</style>
