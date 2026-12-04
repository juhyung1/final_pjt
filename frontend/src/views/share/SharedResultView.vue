<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { toApiError } from '@/api/http'
import { holdReasonText, quadrantOf, scoreText } from '@/api/analyses'
import {
  RANKING_NOTE,
  dateTimeText,
  getSharedAnalysis,
  isStaleShared,
  sharedErrorView,
  sharedScoreKind,
} from '@/api/shares'
import QuadrantBadge from '@/components/analysis/QuadrantBadge.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import CompetencyTagList from '@/components/record/CompetencyTagList.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'

// S-32 공유 결과 보기 (JL15, 공개). 로그인 없이 링크(/shared/토큰)로 연다. 읽기 전용이다.
// 화면에는 주인이 허용한 값만 온다: 직무·기간·두 점수·4분면(또는 보류 이유)·근거 개수, 주인이 켰다면 근거 경험.
// 링크 주소가 검색에 잡히거나 다른 사이트로 새지 않게 이 화면에 있는 동안 robots=noindex, referrer=no-referrer 를 둔다.
const route = useRoute()

const loading = ref(true)
const result = ref(null)
const failure = ref(null) // sharedErrorView 결과

const token = computed(() => (typeof route.params.token === 'string' ? route.params.token : ''))

let seq = 0
async function load() {
  const mySeq = ++seq
  loading.value = true
  result.value = null
  failure.value = null
  try {
    const data = await getSharedAnalysis(token.value)
    if (mySeq === seq) result.value = data
  } catch (e) {
    if (mySeq === seq) failure.value = sharedErrorView(toApiError(e))
  } finally {
    if (mySeq === seq) loading.value = false
  }
}

const metaTags = []
function setMeta(name, content) {
  const tag = document.createElement('meta')
  tag.name = name
  tag.content = content
  document.head.append(tag)
  metaTags.push(tag)
}

onMounted(() => {
  setMeta('robots', 'noindex')
  setMeta('referrer', 'no-referrer')
  load()
})
onBeforeUnmount(() => {
  seq++
  for (const tag of metaTags) tag.remove()
})
watch(token, load)

const quadrant = computed(() => quadrantOf(result.value?.quadrant))
const isHold = computed(() => sharedScoreKind(result.value) === 'hold')
const stale = computed(() => isStaleShared(result.value))
</script>

<template>
  <div class="page">
    <div v-if="loading" class="page__center" role="status">
      <BaseSpinner size="lg" label="불러오는 중" />
    </div>

    <BaseCard v-else-if="failure">
      <div class="failure" :data-kind="failure.kind">
        <h1 class="failure__title">공유 링크</h1>
        <p class="failure__message" role="alert">{{ failure.message }}</p>
        <BaseButton v-if="failure.retry" variant="secondary" @click="load">다시 시도</BaseButton>
      </div>
    </BaseCard>

    <template v-else-if="result">
      <header class="page__head">
        <p class="eyebrow">멘토에게 공유된 직무 분석 (읽기 전용)</p>
        <h1>{{ result.jobRoleName }}</h1>
        <p class="meta">
          <span>{{ result.sharedBy }}님이 공유했어요</span>
          <span>
            기간
            <time :datetime="result.periodStart">{{ result.periodStart }}</time>
            ~
            <time :datetime="result.periodEnd">{{ result.periodEnd }}</time>
          </span>
        </p>
      </header>

      <p v-if="stale" class="band" role="status">
        작성 뒤 기록이 바뀌었어요. 지금 값과 다를 수 있어요.
      </p>

      <BaseCard title="두 가지 점수">
        <template v-if="isHold">
          <p class="hold">
            <QuadrantBadge :quadrant="null" />
            <span>{{ holdReasonText(result.holdReason) }}</span>
          </p>
        </template>
        <template v-else>
          <dl class="scores">
            <div class="scores__row">
              <dt>해본 정도</dt>
              <dd>{{ scoreText(result.experienceScore) }}<small>/ 100</small></dd>
            </div>
            <div class="scores__row">
              <dt>다시 하고 싶은 정도</dt>
              <dd>{{ scoreText(result.preferenceScore) }}<small>/ 100</small></dd>
            </div>
          </dl>
          <p v-if="quadrant" class="quadrant">
            <QuadrantBadge :quadrant="result.quadrant" />
            <span>{{ quadrant.description }}</span>
          </p>
        </template>
        <p class="evidence">근거 {{ result.evidenceCount }}건을 바탕으로 계산했어요.</p>
      </BaseCard>

      <BaseCard v-if="result.experiences" title="근거가 된 경험">
        <p v-if="result.experiences.length === 0" class="empty">보여 줄 경험이 없어요.</p>
        <ul v-else class="experiences">
          <li v-for="experience in result.experiences" :key="experience.key" class="experience">
            <div class="experience__head">
              <time :datetime="experience.doneDate">{{ experience.doneDate }}</time>
              <ExperienceTypeBadge :type="experience.type" />
            </div>
            <p class="experience__task">{{ experience.task }}</p>
            <CompetencyTagList :tags="experience.competencies" />
          </li>
        </ul>
      </BaseCard>

      <p class="note">{{ RANKING_NOTE }}</p>
      <p class="note">이 링크는 {{ dateTimeText(result.expiresAt) }}까지 볼 수 있어요.</p>
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 640px;
  width: 100%;
  margin-inline: auto;
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-10);
}

.eyebrow {
  margin: 0 0 var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-4);
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.band {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-warning-50);
  font-size: var(--font-size-sm);
  color: var(--color-warning-600);
}

.failure {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-6) var(--space-2);
  text-align: center;
}

.failure__title {
  margin: 0;
  font-size: var(--font-size-lg);
}

.failure__message {
  margin: 0;
  color: var(--color-text-muted);
}

.scores {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-4);
  margin: 0;
}

.scores__row {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.scores dt {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.scores dd {
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-bold);
}

.scores small {
  margin-left: var(--space-1);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-regular);
  color: var(--color-text-muted);
}

.quadrant,
.hold {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin: var(--space-4) 0 0;
  font-size: var(--font-size-sm);
}

.hold {
  margin-top: 0;
}

.evidence {
  margin: var(--space-4) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.empty {
  margin: 0;
  color: var(--color-text-muted);
}

.experiences {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

.experience {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.experience:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

.experience__head {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.experience__task {
  margin: 0;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.note {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

/* 360px: 두 점수가 한 열로 쌓인다 */
@media (max-width: 480px) {
  .scores {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
