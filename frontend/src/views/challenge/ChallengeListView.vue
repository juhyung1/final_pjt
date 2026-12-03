<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { listChallenges } from '@/api/challenges'
import { goalReached } from '@/api/challengeStreak'
import { formatPeriodRange, normalizeSummary } from '@/api/challengeView'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import ChallengeImage from '@/components/challenge/ChallengeImage.vue'
import ChallengePeriodBadge from '@/components/challenge/ChallengePeriodBadge.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-26 챌린지 목록. GET /challenges 가 진행 중 → 시작 전 → 끝남 순으로 정렬해서 주므로 화면은 순서를 바꾸지 않는다.
// 카드 어디를 눌러도 상세(S-27)로 간다. 회원 전용이라 비회원은 라우터가 로그인 화면으로 보낸다.
const router = useRouter()

const items = ref([])
const loading = ref(false)
const loaded = ref(false)
const error = ref(null)

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const data = await listChallenges()
    if (seq !== requestSeq) return
    items.value = data.map(normalizeSummary)
    loaded.value = true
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

load()
</script>

<template>
  <div class="page">
    <header class="page__head">
      <h1>챌린지</h1>
      <p class="page__lead">참여하고, 체크인과 실험으로 인증해서 목표 횟수를 채워 보세요.</p>
    </header>

    <div v-if="loading && !loaded" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError v-else-if="error && !loaded" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <template v-else>
      <LoadError v-if="error" :message="error.message" :request-id="error.requestId">
        <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
      </LoadError>

      <BaseEmpty v-else-if="items.length === 0" message="진행 중인 챌린지가 없어요" />

      <ul v-if="items.length" class="grid" :class="{ 'grid--busy': loading }" :aria-busy="loading">
        <li v-for="item in items" :key="item.id" class="card">
          <ChallengeImage :src="item.imageUrl" :alt="`${item.title} 챌린지 이미지`" />
          <div class="card__body">
            <div class="card__badges">
              <ChallengePeriodBadge :period="item.period" />
              <span v-if="item.joined" class="joined">참여 중</span>
              <span v-if="item.joined && goalReached(item.achieved, item.targetCount)" class="goal">
                목표 달성
              </span>
            </div>
            <h2 class="card__title">
              <RouterLink
                class="card__link"
                :to="{ name: 'ChallengeDetail', params: { id: item.id } }"
              >
                {{ item.title }}
              </RouterLink>
            </h2>
            <dl class="card__facts">
              <div v-if="item.jobRoleName">
                <dt>직무</dt>
                <dd>{{ item.jobRoleName }}</dd>
              </div>
              <div>
                <dt>기간</dt>
                <dd>{{ formatPeriodRange(item.startDate, item.endDate) }}</dd>
              </div>
              <div>
                <dt>목표</dt>
                <dd>
                  {{ item.targetCount }}회<template v-if="item.joined">
                    (지금 {{ item.achieved }}회)</template
                  >
                </dd>
              </div>
            </dl>
          </div>
        </li>
      </ul>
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
  gap: var(--space-1);
}

.page__lead {
  color: var(--color-text-muted);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
  gap: var(--space-4);
}

.grid--busy {
  opacity: 0.6;
}

.card {
  position: relative;
  min-width: 0;
  overflow: hidden;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.card:has(.card__link:focus-visible) {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.card__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-4);
}

.card__badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.joined {
  display: inline-block;
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-success-50);
  color: var(--color-success-600);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-base);
  white-space: nowrap;
}

.goal {
  display: inline-block;
  padding: 2px var(--space-2);
  border-radius: var(--radius-full);
  background: var(--color-warning-50);
  color: var(--color-warning-600);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-base);
  white-space: nowrap;
}

.card__title {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-medium);
}

.card__link {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  color: var(--color-text);
  text-decoration: none;
}

/* 카드 어디를 눌러도 상세로 가도록 링크를 카드 전체로 넓힌다. */
.card__link::after {
  content: '';
  position: absolute;
  inset: 0;
}

.card__link:focus-visible {
  outline: none;
}

.card__facts {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.card__facts div {
  display: flex;
  gap: var(--space-2);
}

.card__facts dt {
  flex: none;
  min-width: 2.5em;
}

.card__facts dd {
  margin: 0;
  min-width: 0;
  color: var(--color-text);
}
</style>
