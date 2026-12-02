<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import {
  changeExperimentStatus,
  deleteExperiment,
  getExperiment,
  STOP_REASON_MAX,
} from '@/api/experiments'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseModal from '@/components/base/BaseModal.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import ExperimentFormModal from '@/components/experiment/ExperimentFormModal.vue'
import ExperimentStatusBadge from '@/components/experiment/ExperimentStatusBadge.vue'
import LoadError from '@/components/record/LoadError.vue'

// S-14 실험 상세. 계획을 보여 주고 상태에 따라 시작·중단·회고 쓰고 완료·전후 비교로 이어 준다.
// 완료(COMPLETED)는 회고 저장(S-15)이 만들므로 여기서는 상태 변경을 보내지 않는다.
const route = useRoute()
const router = useRouter()

const id = computed(() => String(route.params.id))
const experiment = ref(null)
const loading = ref(false)
const error = ref(null)

// 상태 변경·삭제가 실패했을 때 화면 위에 보여 주는 문구(문의 번호 포함).
const actionError = ref('')

function messageOf(err) {
  return err.requestId ? `${err.message} (문의 번호 ${err.requestId})` : err.message
}

let requestSeq = 0
async function load() {
  const seq = ++requestSeq
  loading.value = true
  error.value = null
  // 다른 실험으로 바뀌면 이전 실험과 열려 있던 창을 바로 지운다. 화면과 대상이 어긋나지 않게 한다.
  if (experiment.value && String(experiment.value.id) !== id.value) {
    experiment.value = null
    confirmOpen.value = false
    stopOpen.value = false
    editOpen.value = false
  }
  try {
    const data = await getExperiment(id.value)
    if (seq !== requestSeq) return
    experiment.value = data
  } catch (e) {
    if (seq !== requestSeq) return
    const err = toApiError(e)
    if (err.status === 403) {
      router.push('/')
      return
    }
    experiment.value = null
    error.value = err
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

watch(
  id,
  () => {
    actionError.value = ''
    if (route.name === 'ExperimentDetail') load()
  },
  { immediate: true },
)

const status = computed(() => experiment.value?.status ?? '')
// 계획 수정은 시작 전(계획 상태)에서만 한다. 가능한 상태가 명세에 없어 정한 임시 규칙이다.
const editable = computed(() => status.value === 'PLANNED')

const retro = computed(() => experiment.value?.retrospective ?? null)
const retroLink = computed(() => {
  const link = retro.value?.outputLink
  return typeof link === 'string' && /^https?:\/\//i.test(link) ? link : ''
})

// 상태가 바뀌는 요청이 409(이미 다른 상태)이면 문구를 보여 주고 최신 상태를 다시 불러온다.
async function handleActionError(e) {
  const err = toApiError(e)
  if (err.status === 403) {
    router.push('/')
    return false
  }
  if (err.status === 404) {
    error.value = err
    experiment.value = null
    return false
  }
  actionError.value = messageOf(err)
  if (err.status === 409) await load()
  return true
}

// --- 시작하기 ---
const starting = ref(false)

async function onStart() {
  if (starting.value || !experiment.value) return
  starting.value = true
  actionError.value = ''
  const targetId = experiment.value.id
  try {
    const next = await changeExperimentStatus(targetId, 'IN_PROGRESS')
    if (experiment.value?.id === targetId) experiment.value = next
  } catch (e) {
    await handleActionError(e)
  } finally {
    starting.value = false
  }
}

// --- 중단하기 ---
const stopOpen = ref(false)
const stopReason = ref('')
const stopping = ref(false)
const stopError = ref('')

function askStop() {
  stopReason.value = ''
  stopError.value = ''
  stopOpen.value = true
}

async function onStop() {
  if (stopping.value || !experiment.value) return
  if (stopReason.value.length > STOP_REASON_MAX) {
    stopError.value = `사유는 ${STOP_REASON_MAX}자까지 적을 수 있어요.`
    return
  }
  stopping.value = true
  stopError.value = ''
  const targetId = experiment.value.id
  try {
    const next = await changeExperimentStatus(targetId, 'STOPPED', stopReason.value.trim())
    stopOpen.value = false
    if (experiment.value?.id === targetId) experiment.value = next
  } catch (e) {
    const err = toApiError(e)
    if (err.status === 400) {
      stopError.value = err.fieldErrors[0]?.reason ?? err.message
    } else {
      stopOpen.value = false
      await handleActionError(e)
    }
  } finally {
    stopping.value = false
  }
}

// --- 수정 ---
const editOpen = ref(false)

function onEdited(next) {
  experiment.value = next
}

// 수정 창에서 409·404 가 나면 최신 상태로 다시 불러온다.
async function onEditConflict() {
  editOpen.value = false
  await load()
}

// --- 삭제 ---
const confirmOpen = ref(false)
const deleting = ref(false)
const deleteError = ref('')

function askDelete() {
  deleteError.value = ''
  confirmOpen.value = true
}

async function onDelete() {
  if (deleting.value || !experiment.value) return
  deleting.value = true
  deleteError.value = ''
  try {
    await deleteExperiment(experiment.value.id)
    await router.replace({ name: 'ExperimentList' })
  } catch (e) {
    const err = toApiError(e)
    if (err.status === 404) {
      // 이미 지워졌다. 목적은 이룬 셈이라 목록으로 간다.
      await router.replace({ name: 'ExperimentList' })
    } else if (err.status === 403) {
      router.push('/')
    } else {
      deleteError.value = messageOf(err)
    }
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="page">
    <nav aria-label="이동">
      <RouterLink :to="{ name: 'ExperimentList' }">← 실험 목록</RouterLink>
    </nav>

    <div v-if="loading && !experiment" class="page__center"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="error"
      :message="error.status === 404 ? '실험을 찾을 수 없어요.' : error.message"
      :request-id="error.requestId"
    >
      <BaseButton v-if="error.status !== 404" variant="secondary" @click="load">
        다시 시도
      </BaseButton>
      <BaseButton variant="secondary" @click="router.push({ name: 'ExperimentList' })">
        목록으로
      </BaseButton>
    </LoadError>

    <template v-else-if="experiment">
      <header class="page__head">
        <div class="page__title">
          <p class="page__meta">
            <ExperimentStatusBadge :status="experiment.status" />
            <RouterLink
              v-if="experiment.jobRoleId"
              :to="{ name: 'JobDetail', params: { id: experiment.jobRoleId } }"
            >
              {{ experiment.jobRoleName || '직무 보기' }}
            </RouterLink>
          </p>
          <h1 class="page__task">{{ experiment.task }}</h1>
        </div>
        <div class="page__actions">
          <BaseButton v-if="editable" variant="secondary" @click="editOpen = true">수정</BaseButton>
          <BaseButton variant="danger" @click="askDelete">삭제</BaseButton>
        </div>
      </header>

      <p v-if="actionError" class="notice" role="alert">{{ actionError }}</p>

      <BaseCard title="계획">
        <dl class="facts">
          <div class="facts__row">
            <dt>시간</dt>
            <dd>{{ experiment.budgetMinutes }}분</dd>
          </div>
          <div class="facts__row">
            <dt>기대 결과물</dt>
            <dd>
              <template v-if="experiment.expectedOutput">{{ experiment.expectedOutput }}</template>
              <span v-else class="muted">적지 않았어요</span>
            </dd>
          </div>
          <div class="facts__row">
            <dt>판단 기준</dt>
            <dd>
              <template v-if="experiment.criterion">{{ experiment.criterion }}</template>
              <span v-else class="muted">적지 않았어요</span>
            </dd>
          </div>
        </dl>
      </BaseCard>

      <!-- 상태별 버튼 영역 -->
      <BaseCard v-if="status === 'PLANNED'" title="다음 단계">
        <p class="muted step__desc">준비가 되면 시작하고, 끝나면 회고를 남겨 완료해요.</p>
        <div class="step__actions">
          <BaseButton :loading="starting" @click="onStart">시작하기</BaseButton>
        </div>
      </BaseCard>

      <BaseCard v-else-if="status === 'IN_PROGRESS'" title="진행 중이에요">
        <p class="muted step__desc">회고를 저장하면 실험이 완료돼요.</p>
        <div class="step__actions">
          <BaseButton variant="secondary" @click="askStop">중단하기</BaseButton>
          <BaseButton
            @click="router.push({ name: 'ExperimentRetro', params: { id: experiment.id } })"
          >
            회고 쓰고 완료하기
          </BaseButton>
        </div>
      </BaseCard>

      <template v-else-if="status === 'COMPLETED'">
        <BaseCard title="회고">
          <dl v-if="retro" class="facts">
            <div class="facts__row">
              <dt>실제로 한 일</dt>
              <dd class="facts__long">{{ retro.actual }}</dd>
            </div>
            <div class="facts__row">
              <dt>결과물 링크</dt>
              <dd>
                <a v-if="retroLink" :href="retroLink" target="_blank" rel="noopener noreferrer">
                  {{ retroLink }}
                </a>
                <span v-else-if="retro.outputLink">{{ retro.outputLink }}</span>
                <span v-else class="muted">없어요</span>
              </dd>
            </div>
            <div class="facts__row">
              <dt>어려웠던 점</dt>
              <dd>
                <template v-if="retro.difficulty">{{ retro.difficulty }}</template>
                <span v-else class="muted">적지 않았어요</span>
              </dd>
            </div>
            <div class="facts__row">
              <dt>다시 하고 싶은 정도</dt>
              <dd>
                <template v-if="retro.retryIntent != null">{{ retro.retryIntent }} / 5</template>
                <span v-else class="muted">답하지 않았어요</span>
              </dd>
            </div>
          </dl>
          <p v-else class="muted">회고 내용을 찾지 못했어요.</p>
        </BaseCard>
        <div class="step__actions">
          <BaseButton
            variant="secondary"
            @click="router.push({ name: 'ExperimentCompare', params: { id: experiment.id } })"
          >
            전후 비교 보기
          </BaseButton>
        </div>
      </template>

      <BaseCard v-else-if="status === 'STOPPED'" title="중단했어요">
        <p v-if="experiment.stopReason" class="facts__long">{{ experiment.stopReason }}</p>
        <p v-else class="muted">중단한 사유를 적지 않았어요.</p>
      </BaseCard>
    </template>

    <ExperimentFormModal
      v-model="editOpen"
      :experiment="experiment"
      @saved="onEdited"
      @conflict="onEditConflict"
    />

    <BaseModal v-model="stopOpen" title="실험을 중단할까요?" :close-on-backdrop="!stopping">
      <form id="stop-form" class="stop" novalidate @submit.prevent="onStop">
        <BaseTextarea
          v-model="stopReason"
          label="중단 사유 (선택)"
          rows="3"
          :maxlength="STOP_REASON_MAX"
          :error="stopError"
          hint="적어 두면 나중에 돌아볼 때 도움이 돼요."
        />
      </form>
      <template #footer>
        <BaseButton variant="secondary" :disabled="stopping" @click="stopOpen = false">
          취소
        </BaseButton>
        <BaseButton type="submit" form="stop-form" :loading="stopping">중단하기</BaseButton>
      </template>
    </BaseModal>

    <BaseConfirm
      v-model="confirmOpen"
      title="이 실험을 삭제할까요?"
      :message="
        status === 'COMPLETED'
          ? '삭제하면 되돌릴 수 없어요.\n작성한 회고도 함께 지워져요.'
          : '삭제하면 되돌릴 수 없어요.'
      "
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

.page__title {
  flex: 1 1 16rem;
  min-width: 0;
}

.page__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
  font-size: var(--font-size-sm);
}

.page__task {
  font-size: var(--font-size-xl);
  overflow-wrap: anywhere;
}

.page__actions {
  display: flex;
  gap: var(--space-2);
}

.notice {
  padding: var(--space-3) var(--space-4);
  background: var(--color-danger-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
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
  grid-template-columns: 8rem minmax(0, 1fr);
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

.facts__long {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.step__desc {
  margin-bottom: var(--space-3);
}

.step__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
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

  .step__actions > * {
    flex: 1 1 100%;
  }
}
</style>
