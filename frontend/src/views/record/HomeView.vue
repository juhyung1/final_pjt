<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { getHome } from '@/api/home'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import ExperimentStatusBadge from '@/components/experiment/ExperimentStatusBadge.vue'
import DeadlineBadge from '@/components/posting/DeadlineBadge.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-05 홈. GET /home 한 번으로 안내 문구, 최근 기록 3건, 시작 전 실험, 회고할 실험, 저장 공고 3건을 받아 보여 준다.
// 시작한(진행 중) 실험은 회고를 쓰면 끝나므로 "회고할 실험"에만 보인다. 그래서 위 칸 이름은 "시작 전 실험"이다.
// 회원 전용이라 비회원은 라우터(meta.auth)가 로그인으로 보낸다. 홈이라 403 이어도 다른 곳으로 보내지 않고 오류만 보여 준다.
// 응답 모양은 백엔드 HomeResponse 이고 api/home.js 의 normalizeHome 이 화면 모양으로 바꾼다.
const router = useRouter()

const home = ref(null)
const loading = ref(false)
const error = ref(null)

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const data = await getHome()
    if (seq !== requestSeq) return
    home.value = data
  } catch (e) {
    if (seq !== requestSeq) return
    home.value = null
    error.value = toApiError(e)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

onMounted(load)

const hasNotices = computed(() => (home.value?.notices.length ?? 0) > 0)
</script>

<template>
  <div class="page">
    <h1>홈</h1>

    <div v-if="loading && !home" class="page__center"><BaseSpinner size="lg" /></div>

    <!-- 홈 API 가 없는 서버(배포 시점 차이 등)는 404 를 준다. 오류 대신 주요 화면 바로가기를 보여 준다. -->
    <BaseCard v-else-if="error && error.status === 404" title="바로가기">
      <p class="fallback__text">홈 요약은 아직 준비 중이에요. 아래에서 바로 시작할 수 있어요.</p>
      <ul class="fallback">
        <li><RouterLink :to="{ name: 'ExperienceNew' }">경험 기록하기</RouterLink></li>
        <li><RouterLink :to="{ name: 'ExperienceList' }">내 기록 보기</RouterLink></li>
        <li><RouterLink :to="{ name: 'ExperimentList' }">내 실험 보기</RouterLink></li>
        <li><RouterLink :to="{ name: 'PostingList' }">공고 검색하기</RouterLink></li>
      </ul>
    </BaseCard>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="home">
      <ul v-if="hasNotices" class="notices" aria-label="안내">
        <li v-for="notice in home.notices" :key="notice.key" class="notice">
          <p class="notice__text">{{ notice.text }}</p>
          <RouterLink v-if="notice.to" class="notice__action" :to="notice.to">
            {{ notice.actionLabel }}
          </RouterLink>
        </li>
      </ul>

      <div class="grid">
        <BaseCard title="최근 기록">
          <ul v-if="home.recentExperiences.length" class="rows">
            <li v-for="item in home.recentExperiences" :key="item.id" class="row">
              <div class="row__meta">
                <time :datetime="item.doneDate">{{ item.doneDate }}</time>
                <ExperienceTypeBadge v-if="item.type" :type="item.type" />
              </div>
              <RouterLink
                class="row__link"
                :to="{ name: 'ExperienceDetail', params: { id: String(item.id) } }"
              >
                {{ item.task }}
              </RouterLink>
            </li>
          </ul>
          <BaseEmpty v-else message="아직 기록이 없어요.">
            <BaseButton @click="router.push({ name: 'ExperienceNew' })"
              >첫 경험 기록하기</BaseButton
            >
          </BaseEmpty>
          <template v-if="home.recentExperiences.length" #footer>
            <RouterLink :to="{ name: 'ExperienceList' }">더 보기</RouterLink>
          </template>
        </BaseCard>

        <BaseCard title="시작 전 실험">
          <ul v-if="home.ongoingExperiments.length" class="rows">
            <li v-for="item in home.ongoingExperiments" :key="item.id" class="row">
              <div class="row__meta">
                <ExperimentStatusBadge :status="item.status" />
                <span v-if="item.jobRoleName">{{ item.jobRoleName }}</span>
                <span v-if="item.budgetMinutes" class="row__minutes"
                  >{{ item.budgetMinutes }}분</span
                >
              </div>
              <RouterLink
                class="row__link"
                :to="{ name: 'ExperimentDetail', params: { id: String(item.id) } }"
              >
                {{ item.task }}
              </RouterLink>
            </li>
          </ul>
          <BaseEmpty v-else message="시작 전 실험이 없어요.">
            <BaseButton @click="router.push({ name: 'ExperimentProposal' })">
              실험 제안 받기
            </BaseButton>
          </BaseEmpty>
        </BaseCard>

        <BaseCard title="회고할 실험">
          <ul v-if="home.retroExperiments.length" class="rows">
            <li v-for="item in home.retroExperiments" :key="item.id" class="row">
              <div class="row__meta">
                <ExperimentStatusBadge :status="item.status" />
                <span v-if="item.jobRoleName">{{ item.jobRoleName }}</span>
              </div>
              <RouterLink
                class="row__link"
                :to="{ name: 'ExperimentRetro', params: { id: String(item.id) } }"
              >
                {{ item.task }}
              </RouterLink>
              <p class="row__hint">회고 쓰기</p>
            </li>
          </ul>
          <p v-else class="muted">회고할 실험이 없어요.</p>
        </BaseCard>

        <BaseCard title="저장한 공고">
          <ul v-if="home.savedPostings.length" class="rows">
            <li v-for="item in home.savedPostings" :key="item.id" class="row">
              <div class="row__meta">
                <DeadlineBadge :end-date="item.expiresAt" :expired="item.expired" />
                <span v-if="item.company">{{ item.company }}</span>
              </div>
              <RouterLink
                class="row__link"
                :to="{ name: 'PostingDetail', params: { id: String(item.id) } }"
              >
                {{ item.title }}
              </RouterLink>
            </li>
          </ul>
          <BaseEmpty v-else message="저장한 공고가 없어요.">
            <BaseButton @click="router.push({ name: 'PostingList' })">공고 검색하기</BaseButton>
          </BaseEmpty>
          <template v-if="home.savedPostings.length" #footer>
            <RouterLink :to="{ name: 'ScrapList' }">더 보기</RouterLink>
          </template>
        </BaseCard>
      </div>
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.notices {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.notice {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
  padding: var(--space-3) var(--space-4);
  background: var(--color-primary-50);
  border-radius: var(--radius-md);
}

.notice__text {
  flex: 1 1 14rem;
  min-width: 0;
  color: var(--color-primary-700);
  overflow-wrap: anywhere;
}

.notice__action {
  font-weight: var(--font-weight-medium);
}

.grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
  align-items: start;
}

@media (min-width: 1024px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.muted {
  color: var(--color-text-muted);
}

.rows {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.row {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--color-border);
}

.row:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

.row__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.row__minutes::before {
  content: '·';
  margin-right: var(--space-2);
}

.row__link {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  color: var(--color-text);
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
  text-decoration: none;
}

.row__link:hover {
  text-decoration: underline;
}

.row__hint {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.fallback__text {
  margin-bottom: var(--space-3);
  color: var(--color-text-muted);
}

.fallback {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
}
</style>
