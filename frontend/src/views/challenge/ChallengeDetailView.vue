<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  certifyChallenge,
  getChallenge,
  joinChallenge,
  leaveChallenge,
  uncertifyChallenge,
} from '@/api/challenges'
import {
  challengeErrorMessage,
  formatPeriodRange,
  getCheckin,
  listCheckinCandidates,
  listExperimentCandidates,
  normalizeDetail,
} from '@/api/challengeView'
import { buildCalendar, seoulToday, summarizeStreak } from '@/api/challengeStreak'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import ChallengeBadgeRow from '@/components/challenge/ChallengeBadgeRow.vue'
import ChallengeImage from '@/components/challenge/ChallengeImage.vue'
import ChallengePeriodBadge from '@/components/challenge/ChallengePeriodBadge.vue'
import ChallengeRecordCalendar from '@/components/challenge/ChallengeRecordCalendar.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-27 챌린지 상세. 참여·취소, 달성도 막대, 기록 현황(기록한 날·연속·배지, JL13), 체크인·실험 인증과 인증 내역을 한 화면에서 한다.
// 인증·인증 취소는 서버가 "진행 중(period=ONGOING)이고 참여 중"일 때만 받는다. 화면도 서버가 준 period 로
// 같은 기준을 써서 비활성으로 보여 준다(브라우저 날짜와 비교하지 않는다).
const route = useRoute()
const router = useRouter()

const id = computed(() => String(route.params.id))
const challenge = ref(null)
const loading = ref(false)
const error = ref(null)

// 참여·인증 같은 변경 요청이 진행 중이면 다른 변경 버튼을 모두 잠근다(더블 클릭·동시 요청 방지).
const busyKey = ref('') // 진행 중인 변경 요청 이름(join·leave·certify·uncertify·open). 비어 있으면 놀고 있다.
const busy = computed(() => busyKey.value !== '')
const actionError = ref('')
const notice = ref('')

// 인증할 활동 고르기 상태(아래 loadCandidates 가 채운다)
const activityType = ref('CHECKIN')
const selected = ref('')
const candidates = ref([])
const candidatesLoading = ref(false)
const candidatesError = ref('')

const ACTIVITY_TYPES = [
  { value: 'CHECKIN', label: '체크인' },
  { value: 'EXPERIMENT', label: '실험' },
]
const typeLabel = (value) => ACTIVITY_TYPES.find((t) => t.value === value)?.label ?? value

let requestSeq = 0
/** silent: 변경 요청 뒤 새로 읽을 때. 화면을 비우거나 로딩 표시로 바꾸지 않는다. */
async function load({ silent = false } = {}) {
  const seq = ++requestSeq
  if (!silent) {
    loading.value = true
    error.value = null
  }
  try {
    const data = await getChallenge(id.value)
    if (seq !== requestSeq) return
    challenge.value = normalizeDetail(data)
    error.value = null
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    if (silent && err.status !== 404) {
      actionError.value = challengeErrorMessage(err)
      return
    }
    challenge.value = null
    error.value = err
  } finally {
    if (seq === requestSeq && !silent) loading.value = false
  }
}

watch(
  id,
  () => {
    if (route.name !== 'ChallengeDetail') return
    // 다른 챌린지로 바뀌면 이전 챌린지의 내용과 메시지를 바로 지운다.
    challenge.value = null
    actionError.value = ''
    notice.value = ''
    activityType.value = 'CHECKIN'
    load()
  },
  { immediate: true },
)

const notFound = computed(() => error.value?.status === 404)
const participation = computed(() => challenge.value?.participation ?? null)
const joined = computed(() => participation.value !== null)
const period = computed(() => challenge.value?.period ?? '')
const canCertify = computed(() => joined.value && period.value === 'ONGOING')

// 인증 영역이 잠긴 이유. 참여 전 → 시작 전 → 끝남 순으로 안내한다.
const lockedReason = computed(() => {
  if (canCertify.value || !challenge.value) return ''
  if (!joined.value) return '챌린지에 참여한 뒤에 인증할 수 있어요.'
  if (period.value === 'UPCOMING') return '챌린지가 시작되면 인증할 수 있어요.'
  return '끝난 챌린지라 더 이상 인증하거나 인증을 취소할 수 없어요.'
})

const progress = computed(() => participation.value?.progress ?? null)
const barWidth = computed(() => `${Math.max(0, Math.min(100, progress.value?.rate ?? 0))}%`)

// --- 기록 현황(JL13): 인증 내역의 날짜로 화면에서 계산한다(서버 변경 없음). 규칙은 challengeStreak.js 에 있다. ---
// 오늘은 Asia/Seoul 날짜. 상세를 새로 읽을 때마다(challenge 가 바뀔 때) 다시 구한다.
const today = computed(() => (challenge.value ? seoulToday() : ''))
const record = computed(() => {
  if (!challenge.value || !participation.value || !progress.value) return null
  return summarizeStreak({
    certifications: participation.value.certifications,
    startDate: challenge.value.startDate,
    endDate: challenge.value.endDate,
    period: period.value,
    today: today.value,
    achieved: progress.value.achieved,
    targetCount: progress.value.targetCount,
  })
})
const weeks = computed(() =>
  record.value
    ? buildCalendar({
        startDate: challenge.value.startDate,
        endDate: challenge.value.endDate,
        today: today.value,
        recordedCounts: record.value.recordedCounts,
        futureCounts: record.value.futureCounts,
      })
    : [],
)

// --- 변경 요청 공통 처리 ---
async function handleActionError(e, targetId, action) {
  const err = toApiError(e)
  if (err.status === 403) {
    router.push('/')
    return
  }
  if (err.status === 404 && err.code === 'CHALLENGE_NOT_FOUND') {
    challenge.value = null
    error.value = err
    return
  }
  actionError.value = challengeErrorMessage(err, action)
  // 409(이미 참여·이미 인증·기간 지남 등)나 404(활동·인증 내역 없음)는 화면이 오래된 것이니 다시 읽는다.
  if (err.status === 409 || err.status === 404) {
    await load({ silent: true })
    if (err.code === 'ACTIVITY_NOT_FOUND' && id.value === targetId) await loadCandidates()
  }
}

async function run(key, task) {
  if (busy.value || !challenge.value) return
  const targetId = id.value
  busyKey.value = key
  actionError.value = ''
  notice.value = ''
  try {
    await task()
  } catch (e) {
    if (id.value === targetId) await handleActionError(e, targetId, key)
  } finally {
    busyKey.value = ''
  }
}

// --- 참여·취소 ---
function onJoin() {
  return run('join', async () => {
    const targetId = id.value
    const data = await joinChallenge(targetId)
    if (id.value !== targetId) return
    requestSeq++ // 진행 중이던 읽기가 있으면 응답으로 덮어쓰지 않게 한다.
    challenge.value = normalizeDetail(data)
    notice.value = '챌린지에 참여했어요.'
  })
}

function onLeave() {
  return run('leave', async () => {
    const targetId = id.value
    await leaveChallenge(targetId)
    if (id.value !== targetId) return
    await load({ silent: true })
    notice.value = '참여를 취소했어요. 다시 참여하면 이전 인증이 되살아나요.'
  })
}

// --- 인증할 활동 고르기 ---
const certifiedKeys = computed(
  () =>
    new Set(
      (participation.value?.certifications ?? []).map((c) => `${c.activityType}:${c.activityId}`),
    ),
)
// 이미 인증한 활동은 선택지에서 뺀다(같은 활동은 한 번만 인증된다).
const options = computed(() =>
  candidates.value.filter((c) => !certifiedKeys.value.has(`${activityType.value}:${c.id}`)),
)

let candidateSeq = 0
async function loadCandidates() {
  const seq = ++candidateSeq
  candidates.value = []
  selected.value = ''
  candidatesError.value = ''
  const current = challenge.value
  if (!current || !canCertify.value) {
    candidatesLoading.value = false
    return
  }
  candidatesLoading.value = true
  try {
    const fetchCandidates =
      activityType.value === 'CHECKIN' ? listCheckinCandidates : listExperimentCandidates
    const rows = await fetchCandidates(current.startDate, current.endDate)
    if (seq !== candidateSeq) return
    candidates.value = rows
  } catch (e) {
    if (seq !== candidateSeq) return
    candidatesError.value = toApiError(e).message
  } finally {
    if (seq === candidateSeq) candidatesLoading.value = false
  }
}

// 챌린지·인증 가능 여부·활동 종류가 바뀔 때만 후보를 다시 읽는다(변경 뒤 새로 읽는 것으로는 부르지 않는다).
watch(() => `${challenge.value?.id}|${canCertify.value}|${activityType.value}`, loadCandidates, {
  immediate: true,
})

function onCertify() {
  if (!selected.value) return undefined
  return run('certify', async () => {
    const targetId = id.value
    await certifyChallenge(targetId, activityType.value, Number(selected.value))
    if (id.value !== targetId) return
    selected.value = ''
    await load({ silent: true })
    notice.value = '활동을 인증했어요.'
  })
}

function onUncertify(cert) {
  return run('uncertify', async () => {
    const targetId = id.value
    await uncertifyChallenge(targetId, cert.activityType, cert.activityId)
    if (id.value !== targetId) return
    await load({ silent: true })
    notice.value = '인증을 취소했어요.'
  })
}

// 체크인은 인증 내역에 경험 기록 id 가 없어서, 누르면 체크인을 읽어 그 경험 기록(S-08)으로 보낸다.
function openCheckin(cert) {
  return run('open', async () => {
    // 응답이 오기 전에 사용자가 다른 화면으로 갔으면 끌고 오지 않는다.
    const from = route.fullPath
    const checkin = await getCheckin(cert.activityId)
    if (route.fullPath !== from) return
    router.push({ name: 'ExperienceDetail', params: { id: checkin.experienceId } })
  })
}
</script>

<template>
  <div class="page">
    <RouterLink class="back" :to="{ name: 'ChallengeList' }">← 챌린지 목록</RouterLink>

    <div v-if="loading && !challenge" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="notFound"
      message="챌린지를 찾을 수 없어요."
      :request-id="error.requestId"
    >
      <BaseButton variant="secondary" @click="router.push({ name: 'ChallengeList' })">
        챌린지 목록으로
      </BaseButton>
    </LoadError>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="load()">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="challenge">
      <article class="hero">
        <ChallengeImage :src="challenge.imageUrl" :alt="`${challenge.title} 챌린지 이미지`" />
        <div class="hero__body">
          <div class="hero__badges">
            <ChallengePeriodBadge :period="challenge.period" />
            <span v-if="joined" class="joined">참여 중</span>
          </div>
          <h1 class="hero__title">{{ challenge.title }}</h1>
          <dl class="facts">
            <div v-if="challenge.jobRoleName">
              <dt>직무</dt>
              <dd>{{ challenge.jobRoleName }}</dd>
            </div>
            <div>
              <dt>기간</dt>
              <dd>{{ formatPeriodRange(challenge.startDate, challenge.endDate) }}</dd>
            </div>
            <div>
              <dt>목표</dt>
              <dd>{{ challenge.targetCount }}건</dd>
            </div>
          </dl>
          <p v-if="challenge.description" class="hero__desc">{{ challenge.description }}</p>
        </div>
      </article>

      <p v-if="actionError" class="message message--error" role="alert">{{ actionError }}</p>
      <p v-else-if="notice" class="message" role="status">{{ notice }}</p>

      <BaseCard title="참여">
        <div class="join">
          <template v-if="!joined">
            <BaseButton
              :loading="busyKey === 'join'"
              :disabled="busy || period === 'ENDED'"
              @click="onJoin"
            >
              참여하기
            </BaseButton>
            <p class="hint">
              {{
                period === 'ENDED'
                  ? '끝난 챌린지에는 참여할 수 없어요.'
                  : period === 'UPCOMING'
                    ? '시작 전에도 미리 참여할 수 있어요.'
                    : '참여한 뒤에 체크인·실험을 인증할 수 있어요.'
              }}
            </p>
          </template>
          <template v-else>
            <BaseButton
              variant="secondary"
              :loading="busyKey === 'leave'"
              :disabled="busy"
              @click="onLeave"
              >참여 취소</BaseButton
            >
            <p class="hint">취소해도 인증 기록은 남아 있다가 다시 참여하면 되살아나요.</p>
          </template>
        </div>
      </BaseCard>

      <BaseCard v-if="joined && progress" title="달성도">
        <div class="progress">
          <div
            class="progress__track"
            role="progressbar"
            aria-label="챌린지 달성도"
            aria-valuemin="0"
            :aria-valuemax="progress.targetCount"
            :aria-valuenow="Math.min(progress.achieved, progress.targetCount)"
            :aria-valuetext="`인증 ${progress.achieved}건, 목표 ${progress.targetCount}건`"
          >
            <div class="progress__bar" :style="{ width: barWidth }"></div>
          </div>
          <p class="progress__text">
            인증 <strong>{{ progress.achieved }}</strong>건 / 목표 {{ progress.targetCount }}건 ({{
              progress.rate
            }}%)
          </p>
        </div>
      </BaseCard>

      <BaseCard v-if="joined && record" title="기록 현황">
        <div class="record">
          <p v-if="record.recordedDays === 0" class="record__summary">
            아직 기록한 날이 없어요.
          </p>
          <p v-else class="record__summary">
            <span>기록한 날 <strong>{{ record.recordedDays }}</strong>일</span>
            <span aria-hidden="true"> · </span>
            <span>최장 연속 <strong>{{ record.longestStreak }}</strong>일</span>
            <template v-if="record.currentStreak !== null">
              <span aria-hidden="true"> · </span>
              <span>현재 연속 <strong>{{ record.currentStreak }}</strong>일</span>
            </template>
          </p>
          <ChallengeRecordCalendar :weeks="weeks" :today="today" />
          <ChallengeBadgeRow :badges="record.badges" />
          <p v-if="record.futureCount > 0" class="hint">
            오늘 이후 날짜의 인증 {{ record.futureCount }}건은 기록한 날과 연속에 세지 않아요.
          </p>
          <p class="hint">
            같은 날 여러 번 인증해도 하루로 세요. 목표 횟수는 인증 건수 기준이에요.
          </p>
        </div>
      </BaseCard>

      <BaseCard title="활동 인증">
        <p v-if="lockedReason" class="hint">{{ lockedReason }}</p>
        <form class="certify" @submit.prevent="onCertify">
          <fieldset class="types" :disabled="!canCertify || busy">
            <legend>활동 종류</legend>
            <label v-for="type in ACTIVITY_TYPES" :key="type.value" class="types__option">
              <input v-model="activityType" type="radio" name="activityType" :value="type.value" />
              {{ type.label }}
            </label>
          </fieldset>

          <BaseSelect
            v-model="selected"
            label="인증할 활동"
            :disabled="!canCertify || busy || candidatesLoading || options.length === 0"
            :hint="
              canCertify && !candidatesLoading && !candidatesError && options.length === 0
                ? `기간 안에 인증할 수 있는 ${typeLabel(activityType)}이 없어요.`
                : activityType === 'EXPERIMENT'
                  ? '회고까지 마쳐서 완료된 실험만 인증할 수 있어요.'
                  : ''
            "
          >
            <option value="">
              {{ candidatesLoading ? '불러오는 중...' : '활동을 골라 주세요' }}
            </option>
            <option v-for="item in options" :key="item.id" :value="String(item.id)">
              {{ item.date }} · {{ item.label }}
            </option>
          </BaseSelect>

          <div v-if="candidatesError" class="load-fail" role="alert">
            <p>{{ candidatesError }}</p>
            <BaseButton variant="secondary" size="sm" @click="loadCandidates">다시 시도</BaseButton>
          </div>

          <BaseButton
            type="submit"
            :loading="busyKey === 'certify'"
            :disabled="busy || !canCertify || !selected"
          >
            인증하기
          </BaseButton>
        </form>
      </BaseCard>

      <BaseCard v-if="joined" title="인증 내역">
        <p v-if="participation.certifications.length === 0" class="hint">
          아직 인증한 활동이 없어요.
        </p>
        <ul v-else class="certs">
          <li v-for="cert in participation.certifications" :key="cert.id" class="cert">
            <div class="cert__main">
              <span class="cert__type">{{ typeLabel(cert.activityType) }}</span>
              <RouterLink
                v-if="cert.activityType === 'EXPERIMENT'"
                class="cert__label"
                :to="{ name: 'ExperimentDetail', params: { id: cert.activityId } }"
              >
                {{ cert.label }}
              </RouterLink>
              <button
                v-else
                type="button"
                class="cert__label cert__label--button"
                :disabled="busy"
                @click="openCheckin(cert)"
              >
                {{ cert.label }}
              </button>
              <time class="cert__date" :datetime="cert.activityDate">{{ cert.activityDate }}</time>
            </div>
            <BaseButton
              variant="secondary"
              size="sm"
              :disabled="!canCertify || busy"
              :aria-label="`${cert.label} 인증 취소`"
              @click="onUncertify(cert)"
            >
              인증 취소
            </BaseButton>
          </li>
        </ul>
      </BaseCard>
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 760px;
  margin: 0 auto;
  width: 100%;
}

.back {
  align-self: flex-start;
  font-size: var(--font-size-sm);
}

.page__center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.hero {
  overflow: hidden;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
}

.hero__body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4) var(--space-5);
}

.hero__badges {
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

.hero__title {
  font-size: var(--font-size-xl);
}

.facts {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.facts div {
  display: flex;
  gap: var(--space-2);
}

.facts dt {
  flex: none;
  min-width: 2.5em;
}

.facts dd {
  margin: 0;
  min-width: 0;
  color: var(--color-text);
}

.hero__desc {
  white-space: pre-line;
}

.message {
  padding: var(--space-3) var(--space-4);
  background: var(--color-primary-50);
  border-radius: var(--radius-md);
  color: var(--color-primary-700);
}

.message--error {
  background: var(--color-danger-50);
  color: var(--color-danger-600);
}

.hint {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.join {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.progress {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.progress__track {
  height: 12px;
  overflow: hidden;
  background: var(--color-neutral-100);
  border-radius: var(--radius-full);
}

.progress__bar {
  height: 100%;
  background: var(--color-primary-600);
  border-radius: var(--radius-full);
  transition: width 0.3s;
}

.progress__text {
  font-size: var(--font-size-sm);
}

.record {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
}

.record__summary {
  display: flex;
  flex-wrap: wrap;
  gap: 0 var(--space-1);
}

.certify {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
  margin-top: var(--space-3);
}

.certify > :deep(.field) {
  align-self: stretch;
}

.types {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.types legend {
  padding: 0;
  margin-bottom: var(--space-1);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.types__option {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 32px;
}

.types:disabled {
  color: var(--color-text-muted);
}

.load-fail {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

.certs {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.cert {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2) var(--space-3);
  padding-bottom: var(--space-3);
  border-bottom: 1px solid var(--color-border);
}

.cert:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

.cert__main {
  display: flex;
  flex: 1 1 200px;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.cert__type,
.cert__date {
  font-size: var(--font-size-xs);
  color: var(--color-text-muted);
}

.cert__label {
  min-width: 0;
  overflow-wrap: anywhere;
}

.cert__label--button {
  padding: 0;
  background: none;
  border: 0;
  color: var(--color-link);
  font: inherit;
  text-align: left;
  text-decoration: underline;
  cursor: pointer;
}

.cert__label--button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
