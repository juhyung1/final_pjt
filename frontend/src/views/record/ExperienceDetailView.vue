<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { deleteExperience, getExperience, levelLabel, reasonLabel } from '@/api/experiences'
import { deleteCheckin } from '@/api/checkins'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import LoadError from '@/components/record/LoadError.vue'
import CheckinModal from '@/components/record/CheckinModal.vue'
import GithubLinksCard from '@/components/github/GithubLinksCard.vue'
import ExperienceTeamCard from '@/components/team/ExperienceTeamCard.vue'

// S-08 경험 기록 상세. 기록·역량 태그·체크인을 보여 주고 수정·삭제로 이어 준다.
const route = useRoute()
const router = useRouter()

const id = computed(() => String(route.params.id))
const record = ref(null)
const loading = ref(false)
const error = ref(null)
const checkinOpen = ref(false)
const selectedCheckin = ref(null)
const checkinDeleteOpen = ref(false)
const checkinDeleting = ref(false)
const checkinDeleteError = ref('')
const checkinSaved = ref(false)

// S-07 이 저장하고 넘어올 때 붙이는 쿼리 표시. 한 번 읽고 주소에서 지워서 새로고침하면 다시 뜨지 않게 한다.
//   ?updated=1  수정하고 왔다 → "분석이 오래됐어요" 안내
//   ?checkin=new 새로 작성하고 왔다 → 1분 체크인(S-09)을 연다
const showUpdatedNotice = ref(route.query.updated === '1')
const checkinRequested = ref(route.query.checkin === 'new')
if (showUpdatedNotice.value || checkinRequested.value) {
  router.replace({ query: {} })
}

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  // 다른 기록으로 바뀌면 이전 기록과 삭제 확인창을 바로 지운다.
  // 그래야 화면에 보이는 기록과 지워지는 기록이 어긋나지 않는다.
  if (record.value && String(record.value.id) !== String(id.value)) {
    record.value = null
    confirmOpen.value = false
  }
  try {
    const data = await getExperience(id.value)
    if (seq !== requestSeq) return
    record.value = data
    if (checkinRequested.value) {
      checkinRequested.value = false
      selectedCheckin.value = null
      // record가 렌더링돼 닫힌 모달이 마운트된 뒤 열어 포커스 초기화가 실행되게 한다.
      await nextTick()
      if (seq !== requestSeq) return
      checkinOpen.value = true
    }
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    record.value = null
    error.value = err
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

// 저장 직후 이 화면으로 올 때와, 다른 경로로 떠나는 중에는 불러오지 않는다.
watch(
  id,
  () => {
    if (route.name === 'ExperienceDetail') load()
  },
  { immediate: true },
)

// 결과물 링크는 http(s) 주소일 때만 링크로 연다(javascript: 같은 주소 차단).
const safeLink = computed(() => {
  const link = record.value?.outputLink
  return typeof link === 'string' && /^https?:\/\//i.test(link) ? link : ''
})

// --- 삭제 ---
const confirmOpen = ref(false)
const deleting = ref(false)
const deleteError = ref('')

function askDelete() {
  deleteError.value = ''
  confirmOpen.value = true
}

async function onDelete() {
  // 화면에 보이는 기록만 지운다.
  if (deleting.value || !record.value) return
  const targetId = record.value.id
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteExperience(targetId)
    await router.replace({ name: 'ExperienceList' })
  } catch (e) {
    const err = toApiError(e)
    if (err.status === 404) {
      // 이미 지워졌다. 목적은 이룬 셈이라 목록으로 간다.
      await router.replace({ name: 'ExperienceList' })
    } else if (err.status === 403) {
      router.push('/')
    } else {
      deleteError.value = err.requestId
        ? `${err.message} (문의 번호 ${err.requestId})`
        : err.message
    }
  } finally {
    deleting.value = false
  }
}

function checkinFacts(checkin) {
  return [
    checkin.immersion != null && ['몰입도', `${checkin.immersion} / 5`],
    checkin.retryIntent != null && ['다시 하고 싶은 정도', `${checkin.retryIntent} / 5`],
    checkin.difficulty && ['어려웠던 이유', checkin.difficulty],
  ].filter(Boolean)
}
function editCheckin(checkin = null) {
  selectedCheckin.value = checkin
  checkinOpen.value = true
}
function onCheckinSaved() {
  checkinSaved.value = true
  load()
}
function askDeleteCheckin(checkin) {
  selectedCheckin.value = checkin
  checkinDeleteError.value = ''
  checkinDeleteOpen.value = true
}
async function onDeleteCheckin() {
  if (checkinDeleting.value || !selectedCheckin.value) return
  checkinDeleting.value = true
  try {
    await deleteCheckin(selectedCheckin.value.id)
    checkinDeleteOpen.value = false
    await load()
  } catch (e) { checkinDeleteError.value = toApiError(e).message }
  finally { checkinDeleting.value = false }
}
</script>

<template>
  <div class="page">
    <nav aria-label="이동">
      <RouterLink :to="{ name: 'ExperienceList' }">← 경험 기록 목록</RouterLink>
    </nav>

    <div v-if="loading && !record" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      :message="error.status === 404 ? '기록을 찾을 수 없어요.' : error.message"
      :request-id="error.requestId"
    >
      <BaseButton v-if="error.status !== 404" variant="secondary" @click="load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'ExperienceList' })">
        목록으로
      </BaseButton>
    </LoadError>

    <template v-else-if="record">
      <header class="page__head">
        <div class="page__title">
          <h1>경험 기록</h1>
          <p class="page__meta">
            <time :datetime="record.doneDate">{{ record.doneDate }}</time>
            <ExperienceTypeBadge :type="record.type" />
          </p>
        </div>
        <div class="page__actions">
          <BaseButton
            variant="secondary"
            @click="router.push({ name: 'ExperienceEdit', params: { id: record.id } })"
          >
            수정
          </BaseButton>
          <BaseButton variant="danger" @click="askDelete">삭제</BaseButton>
        </div>
      </header>

      <p v-if="showUpdatedNotice" class="notice" role="status">기록이 바뀌어 분석이 오래됐어요.</p>

      <BaseCard title="기록">
        <dl class="facts">
          <div class="facts__row">
            <dt>날짜</dt>
            <dd>{{ record.doneDate }}</dd>
          </div>
          <div class="facts__row">
            <dt>종류</dt>
            <dd><ExperienceTypeBadge :type="record.type" /></dd>
          </div>
          <div class="facts__row">
            <dt>한 일</dt>
            <dd class="facts__task">{{ record.task }}</dd>
          </div>
          <div class="facts__row">
            <dt>결과물 링크</dt>
            <dd>
              <a v-if="safeLink" :href="safeLink" target="_blank" rel="noopener noreferrer">
                {{ safeLink }}
              </a>
              <span v-else-if="record.outputLink">{{ record.outputLink }}</span>
              <span v-else class="muted">없어요</span>
            </dd>
          </div>
        </dl>
      </BaseCard>

      <BaseCard title="역량 태그">
        <ul v-if="record.competencies.length" class="tag-list">
          <li v-for="tag in record.competencies" :key="tag.competencyId" class="tag-list__item">
            <span class="tag-list__name">{{ tag.name }}</span>
            <span class="tag-list__level">{{ levelLabel(tag.level) }}</span>
          </li>
        </ul>
        <p v-else class="muted">붙은 역량 태그가 없어요.</p>
      </BaseCard>

      <BaseCard title="체크인">
        <p v-if="checkinSaved" role="status">체크인을 저장했어요. <RouterLink :to="{ name: 'Analysis' }">직무 분석 보기</RouterLink></p>
        <ul v-if="record.checkins.length" class="checkins">
          <li v-for="checkin in record.checkins" :key="checkin.id" class="checkin">
            <p class="checkin__head">
              <time :datetime="checkin.doneDate">{{ checkin.doneDate }}</time>
              <span class="checkin__reason">{{ reasonLabel(checkin.reason) }}</span>
            </p>
            <dl v-if="checkinFacts(checkin).length" class="checkin__facts">
              <div v-for="[label, value] in checkinFacts(checkin)" :key="label">
                <dt>{{ label }}</dt>
                <dd>{{ value }}</dd>
              </div>
            </dl>
            <div class="page__actions">
              <BaseButton variant="secondary" size="sm" @click="editCheckin(checkin)">수정</BaseButton>
              <BaseButton variant="danger" size="sm" @click="askDeleteCheckin(checkin)">삭제</BaseButton>
            </div>
          </li>
        </ul>
        <p v-else class="muted">아직 체크인이 없어요.</p>
        <BaseButton variant="secondary" @click="editCheckin()">체크인 추가</BaseButton>
      </BaseCard>

      <!-- JL11 팀 공유·피드백. 기록이 바뀌면 카드를 새로 만들어 이전 기록의 피드백이 남지 않게 한다 -->
      <ExperienceTeamCard :key="record.id" :experience-id="record.id" />

      <!-- JL16a GitHub 근거 링크. 표시만 하고 점수·AI 에는 쓰지 않는다. 기록이 바뀌면 카드를 새로 만들어 이전 기록의 링크가 남지 않게 한다 -->
      <GithubLinksCard :key="record.id" :experience-id="record.id" />
    </template>

    <CheckinModal v-if="record" v-model="checkinOpen" :experience-id="record.id" :done-date="record.doneDate" :checkin="selectedCheckin" @saved="onCheckinSaved" />
    <BaseConfirm v-model="checkinDeleteOpen" title="체크인을 삭제할까요?" message="관련 분석이 오래되거나 무효화될 수 있어요." confirm-label="삭제" danger :loading="checkinDeleting" :error="checkinDeleteError" @confirm="onDeleteCheckin" />

    <BaseConfirm
      v-model="confirmOpen"
      title="이 기록을 삭제할까요?"
      message="삭제하면 되돌릴 수 없어요.&#10;관련 AI 결과는 숨겨져요."
      confirm-label="삭제"
      danger
      :loading="deleting"
      :error="deleteError"
      @confirm="onDelete"
    />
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
  padding: var(--space-10);
}

.page__head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
}

.page__meta {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-1);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.page__actions {
  display: flex;
  gap: var(--space-2);
}

.notice {
  padding: var(--space-3) var(--space-4);
  background: var(--color-warning-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-warning-600);
}

.muted {
  color: var(--color-text-muted);
}

.facts {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin: 0;
}

.facts__row {
  display: grid;
  grid-template-columns: 7rem minmax(0, 1fr);
  gap: var(--space-3);
}

.facts dt {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-muted);
}

.facts dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.facts__task {
  white-space: pre-wrap;
}

.tag-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.tag-list__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  background: var(--color-primary-50);
  border-radius: var(--radius-md);
}

.tag-list__name {
  font-weight: var(--font-weight-medium);
  color: var(--color-primary-700);
}

.tag-list__level {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.checkins {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.checkin + .checkin {
  padding-top: var(--space-4);
  border-top: 1px solid var(--color-border);
}

.checkin__head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.checkin__reason {
  color: var(--color-text);
  font-weight: var(--font-weight-medium);
}

.checkin__facts {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: var(--space-2) 0 0;
  font-size: var(--font-size-sm);
}

.checkin__facts > div {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
}

.checkin__facts dt {
  color: var(--color-text-muted);
}

.checkin__facts dd {
  margin: 0;
}

@media (max-width: 480px) {
  .facts__row {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-1);
  }

  .page__actions {
    width: 100%;
  }

  .page__actions > * {
    flex: 1;
  }
}
</style>
