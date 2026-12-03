<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { getGap, ratioText } from '@/api/postings'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-22 경험 공백 분석. GET /postings/gap?jobRoleId= 로 이 직무 공고(마감 포함)가 요구하는 역량을
// 내 기록에 근거가 없는 것(gaps)과 있는 것(evidenced)으로 나눠 보여 준다. 회원 전용이다.
// 비회원은 라우터(meta.auth)가 로그인 화면으로 보내고, 그래도 401 이 오면 http.js 가 로그인 화면으로 보낸다.
const route = useRoute()
const router = useRouter()

const id = computed(() => String(route.params.id))
const gap = ref(null)
const loading = ref(false)
const error = ref(null)

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  try {
    const data = await getGap(id.value)
    if (seq !== requestSeq) return
    gap.value = data
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    gap.value = null
    error.value = err
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(
  id,
  () => {
    if (route.name !== 'JobGap') return
    // 다른 직무로 바뀌면 이전 직무의 결과를 바로 지운다.
    gap.value = null
    load()
  },
  { immediate: true },
)

const isEmpty = computed(() => gap.value !== null && gap.value.postingCount === 0)

// "이 역량 채우기": 실험 제안(S-12)에는 직무만 넘긴다. 역량을 넘기는 방법은 아직 정해지지 않았다.
function fill() {
  router.push({ name: 'ExperimentProposal', query: { jobRoleId: id.value } })
}

// "이 역량이 필요한 공고 보기": 공고 검색(S-19)에 직무 + 그 역량(competencyId)을 넘긴다.
// 공백 분석의 건수가 마감 공고를 포함하므로 includeExpired 도 켜서 두 화면의 건수가 맞게 한다.
// competencyName 은 검색 화면 칩에 보여 줄 이름일 뿐이다(표시 전용).
function postingsTo(item) {
  return {
    name: 'PostingList',
    query: {
      jobRoleId: id.value,
      competencyId: String(item.competencyId),
      competencyName: item.name,
      includeExpired: 'true',
    },
  }
}

// 근거 있는 역량의 "보기"는 가장 최근 기록(experienceIds[0]) 하나로만 연결한다. 여러 건이면 건수만 보여 준다.
function experienceTo(item) {
  return { name: 'ExperienceDetail', params: { id: String(item.experienceIds[0]) } }
}
</script>

<template>
  <div class="page">
    <nav aria-label="이동">
      <RouterLink :to="{ name: 'JobDetail', params: { id } }">← 직무 상세</RouterLink>
    </nav>

    <div v-if="loading && !gap" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      :message="error.status === 404 ? '직무를 찾을 수 없어요.' : error.message"
      :request-id="error.requestId"
    >
      <BaseButton v-if="error.status !== 404" variant="secondary" @click="load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'JobList' })">
        직무 목록으로
      </BaseButton>
    </LoadError>

    <template v-else-if="gap">
      <header class="page__head">
        <h1>경험 공백 분석</h1>
        <p class="page__role">{{ gap.jobRoleName }}</p>
        <p class="page__meta">기준 공고 {{ gap.postingCount }}건 (마감 포함)</p>
      </header>

      <BaseEmpty v-if="isEmpty" message="아직 요구 역량을 확인한 공고가 없어요.">
        <RouterLink :to="{ name: 'PostingList', query: { jobRoleId: id } }">
          공고 보러 가기
        </RouterLink>
      </BaseEmpty>

      <template v-else>
        <p v-if="!gap.hasExperience" class="notice" role="status">
          아직 기록이 없어서 모두 공백이에요.
          <RouterLink :to="{ name: 'ExperienceNew' }">경험 기록하러 가기</RouterLink>
        </p>

        <BaseCard title="기록이 없는 요구 역량">
          <ul v-if="gap.gaps.length" class="rows">
            <li v-for="item in gap.gaps" :key="item.competencyId" class="row">
              <div class="row__info">
                <span class="row__name">{{ item.name }}</span>
                <span class="row__stat">
                  {{ item.postingCount }}건
                  <template v-if="ratioText(item.ratio)"> · {{ ratioText(item.ratio) }}</template>
                  <template v-if="item.requiredPostingCount > 0">
                    · 필수 {{ item.requiredPostingCount }}건
                  </template>
                </span>
              </div>
              <div class="row__actions">
                <BaseButton size="sm" @click="fill">이 역량 채우기</BaseButton>
                <RouterLink class="row__link" :to="postingsTo(item)">
                  이 역량이 필요한 공고 보기
                </RouterLink>
              </div>
            </li>
          </ul>
          <p v-else class="muted">기록이 없는 요구 역량이 없어요. 모두 근거가 있어요.</p>
        </BaseCard>

        <BaseCard title="근거가 있는 역량">
          <ul v-if="gap.evidenced.length" class="rows">
            <li v-for="item in gap.evidenced" :key="item.competencyId" class="row">
              <div class="row__info">
                <span class="row__name">{{ item.name }}</span>
                <span class="row__stat">
                  {{ item.postingCount }}건
                  <template v-if="ratioText(item.ratio)"> · {{ ratioText(item.ratio) }}</template>
                  <template v-if="item.requiredPostingCount > 0">
                    · 필수 {{ item.requiredPostingCount }}건
                  </template>
                </span>
              </div>
              <p v-if="item.experienceIds.length" class="row__record">
                내 기록 {{ item.experienceIds.length }}건
                <RouterLink :to="experienceTo(item)">(보기)</RouterLink>
              </p>
              <div class="row__actions">
                <RouterLink class="row__link" :to="postingsTo(item)">
                  이 역량이 필요한 공고 보기
                </RouterLink>
              </div>
            </li>
          </ul>
          <p v-else class="muted">아직 근거가 확인된 역량이 없어요.</p>
        </BaseCard>
      </template>
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 720px;
  width: 100%;
  margin-inline: auto;
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.page__head {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.page__role {
  font-weight: var(--font-weight-medium);
}

.page__meta {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.notice {
  padding: var(--space-3) var(--space-4);
  background: var(--color-primary-50);
  border-radius: var(--radius-md);
  color: var(--color-primary-700);
  overflow-wrap: anywhere;
}

.muted {
  color: var(--color-text-muted);
}

.rows {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-3);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
}

.row__info {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  flex: 1 1 12rem;
  min-width: 0;
}

.row__name {
  font-weight: var(--font-weight-medium);
  overflow-wrap: anywhere;
}

.row__stat,
.row__record {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.row__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
}

.row__link {
  font-size: var(--font-size-sm);
}
</style>
