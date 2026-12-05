<script setup>
import { computed, onMounted, reactive, ref, toRefs, watch } from 'vue'
import { toApiError } from '@/api/http'
import { todayText } from '@/api/postings'
import {
  SCHEDULE_NOTE,
  createSchedule,
  defaultNewDate,
  deleteSchedule,
  dateLabel,
  discardIdleDraft,
  draftFor,
  emptyScheduleState,
  getSchedules,
  groupByDate,
  listPostingChoices,
  monthLabel,
  monthOf,
  postingOptions,
  runDeleteSchedule,
  runLoadSchedules,
  runSaveSchedule,
  scheduleErrorMessage,
  scheduleTargetKey,
  scheduleTypeLabel,
  selectDraftTarget,
  selectScheduleMonth,
  shiftMonth,
  timeLabel,
  updateSchedule,
} from '@/api/schedules'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseEmpty from '@/components/base/BaseEmpty.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import ScheduleFormModal from '@/components/schedule/ScheduleFormModal.vue'

// S-34 내 일정 (JL20, 회원 전용). 공고 마감·면접 같은 내 일정을 달 단위로 모아 날짜별로 보고, 만들고 고치고 지운다.
// 일정은 이 화면에만 보여 주고 분석 점수·AI 브리핑에는 쓰지 않는다. 값 규칙은 scheduleRules.js, 겹친 요청(달을 빨리 넘길 때·저장 직후)은
// scheduleFlows.js 에 있다. 공고 연결은 관심 공고·지원 현황의 공고 중에서 고른다(처음 입력창을 열 때 한 번 불러온다).
const today = todayText()
const thisMonth = monthOf(today)

const state = reactive(emptyScheduleState(thisMonth))
const {
  loading,
  error,
  items,
  month,
  saving,
  deleting,
  saveError,
  fieldErrors,
  deleteError,
  notice,
} = toRefs(state)

const groups = computed(() => groupByDate(items.value))
const canPrev = computed(() => shiftMonth(month.value, -1) !== null)
const canNext = computed(() => shiftMonth(month.value, 1) !== null)

function load() {
  return runLoadSchedules(state, getSchedules, toApiError)
}
onMounted(load)

function goMonth(delta) {
  state.notice = ''
  if (selectScheduleMonth(state, delta)) load()
}

function goThisMonth() {
  state.notice = ''
  if (selectScheduleMonth(state, thisMonth)) load()
}

// ---- 입력창(만들기·고치기) ----
const formOpen = ref(false)
// 저장하는 중이 아닐 때 입력창을 닫으면 일부러 버린 것이다. 저장 중에 닫은 것만 실패 때 되돌릴 수 있게 초안을 둔다
watch(formOpen, (isOpen) => {
  if (!isOpen) discardIdleDraft(state)
})
const editing = ref(null)

const choices = ref([])
const choiceState = reactive({ loaded: false, loading: false, failed: false })
const choiceOptions = computed(() => postingOptions(choices.value, editing.value))
// 저장하다 실패해 남겨 둔 입력은 같은 대상(새 일정 또는 같은 일정)의 입력창에만 돌려준다
const formDraft = computed(() => draftFor(state, scheduleTargetKey(editing.value)))

async function ensureChoices() {
  if (choiceState.loaded || choiceState.loading) return
  choiceState.loading = true
  choiceState.failed = false
  try {
    choices.value = await listPostingChoices()
    choiceState.loaded = true
  } catch {
    choiceState.failed = true
  } finally {
    choiceState.loading = false
  }
}

function openForm(schedule) {
  editing.value = schedule
  selectDraftTarget(state, scheduleTargetKey(schedule))
  state.notice = ''
  state.saveError = ''
  state.fieldErrors = {}
  formOpen.value = true
  ensureChoices()
}

// 입력을 고치면 그 칸의 오류와 지난 저장 오류를 지운다
function onEdit(field) {
  state.saveError = ''
  if (field && state.fieldErrors[field]) state.fieldErrors = { ...state.fieldErrors, [field]: '' }
}

async function onSubmit(form) {
  const id = editing.value?.id ?? null
  const key = scheduleTargetKey(editing.value)
  const result = await runSaveSchedule(state, form, {
    id,
    send: (payload) => (id === null ? createSchedule(payload) : updateSchedule(id, payload)),
    toError: toApiError,
  })
  // 응답을 기다리는 사이 다른 대상의 입력창을 열었으면 그 입력창은 건드리지 않는다
  const sameTarget = scheduleTargetKey(editing.value) === key
  if (result === 'saved') {
    if (sameTarget) formOpen.value = false
    load()
  } else if (result === 'gone') {
    // 다른 곳에서 이미 지운 일정: 오류 문구는 입력창에 두고, 목록은 새로 받아 지워진 모습으로 맞춘다
    load()
  } else if (result === 'failed' && sameTarget) {
    // 저장 중에 Esc 로 닫았어도 실패 문구가 보이게 다시 연다. 열 때 남겨 둔 초안(formDraft)이 입력을 되돌린다
    formOpen.value = true
  }
}

// ---- 삭제 ----
const confirmOpen = ref(false)
const deleteTarget = ref(null)

function askDelete(schedule) {
  deleteTarget.value = schedule
  state.deleteError = ''
  confirmOpen.value = true
}

async function onDelete() {
  const target = deleteTarget.value
  if (!target) return
  const result = await runDeleteSchedule(state, {
    send: () => deleteSchedule(target.id),
    toError: toApiError,
  })
  if (result === 'deleted') {
    confirmOpen.value = false
    load()
  }
}

const NOTICES = {
  created: '일정을 만들었어요.',
  updated: '일정을 바꿨어요.',
  deleted: '일정을 지웠어요.',
}
</script>

<template>
  <div class="page">
    <header class="head">
      <h1>내 일정</h1>
      <BaseButton @click="openForm(null)">일정 추가</BaseButton>
    </header>
    <p class="note">{{ SCHEDULE_NOTE }}</p>
    <p class="links">
      <RouterLink to="/scraps">관심 공고·지원 현황</RouterLink>
      <RouterLink to="/postings">공고 검색하기</RouterLink>
    </p>

    <nav class="month" aria-label="달 이동">
      <BaseButton variant="secondary" size="sm" :disabled="!canPrev" @click="goMonth(-1)">
        이전 달
      </BaseButton>
      <h2 class="month__label" aria-live="polite">{{ monthLabel(month) }}</h2>
      <BaseButton variant="secondary" size="sm" :disabled="!canNext" @click="goMonth(1)">
        다음 달
      </BaseButton>
      <BaseButton variant="ghost" size="sm" :disabled="month === thisMonth" @click="goThisMonth">
        이번 달
      </BaseButton>
    </nav>

    <p v-if="notice" class="result" role="status">{{ NOTICES[notice] }}</p>

    <div v-if="loading && items.length === 0" class="center"><BaseSpinner /></div>

    <LoadError
      v-else-if="error"
      :message="scheduleErrorMessage(error)"
      :request-id="error.requestId"
    >
      <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
    </LoadError>

    <BaseEmpty v-else-if="groups.length === 0" :message="`${monthLabel(month)}에는 일정이 없어요.`">
      <BaseButton variant="secondary" size="sm" @click="openForm(null)">일정 추가</BaseButton>
    </BaseEmpty>

    <div v-else class="days" :aria-busy="loading || undefined">
      <section v-for="g in groups" :key="g.date" class="day" :aria-label="g.label">
        <h3 class="day__title">{{ g.label }}</h3>
        <ul class="day__list">
          <li v-for="item in g.items" :key="item.id">
            <BaseCard>
              <p class="item__meta">
                <span class="item__type" :class="`item__type--${item.type}`">
                  {{ scheduleTypeLabel(item.type) }}
                </span>
                <span>{{ timeLabel(item.scheduleTime) }}</span>
              </p>
              <h4 class="item__title">{{ item.title }}</h4>
              <p v-if="item.postingId" class="item__posting">
                연결한 공고
                <RouterLink :to="`/postings/${item.postingId}`">
                  {{ item.postingTitle || '공고 보기' }}
                </RouterLink>
              </p>
              <p v-if="item.memo" class="item__memo">{{ item.memo }}</p>
              <div class="item__actions">
                <BaseButton variant="secondary" size="sm" @click="openForm(item)">수정</BaseButton>
                <BaseButton variant="secondary" size="sm" @click="askDelete(item)">삭제</BaseButton>
              </div>
            </BaseCard>
          </li>
        </ul>
      </section>
    </div>

    <ScheduleFormModal
      v-model="formOpen"
      :schedule="editing"
      :default-date="defaultNewDate(month, today)"
      :draft="formDraft"
      :choices="choiceOptions"
      :choices-loading="choiceState.loading"
      :choices-failed="choiceState.failed"
      :saving="saving"
      :save-error="saveError"
      :field-errors="fieldErrors"
      @submit="onSubmit"
      @edit="onEdit"
    />

    <BaseConfirm
      v-model="confirmOpen"
      title="일정 삭제"
      :message="
        deleteTarget
          ? `${dateLabel(deleteTarget.scheduleDate)} '${deleteTarget.title}' 일정을 삭제할까요?`
          : ''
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
  margin-inline: auto;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.note {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  margin: 0;
  font-size: var(--font-size-sm);
}

.month {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
}

.month__label {
  margin: 0;
  font-size: var(--font-size-xl);
}

.result {
  margin: 0;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-success-50);
  color: var(--color-success-600);
  font-size: var(--font-size-sm);
}

.center {
  display: flex;
  justify-content: center;
  padding: var(--space-6);
}

.days {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.day__title {
  margin: 0 0 var(--space-2);
  font-size: var(--font-size-lg);
}

.day__list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.item__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) var(--space-3);
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.item__type {
  padding: 0 var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--color-neutral-100);
  color: var(--color-neutral-700);
  font-weight: var(--font-weight-medium);
}

.item__type--DEADLINE {
  background: var(--color-warning-50);
  color: var(--color-warning-600);
}

.item__type--INTERVIEW {
  background: var(--color-primary-50);
  color: var(--color-primary-700);
}

.item__title {
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-md);
  overflow-wrap: anywhere;
}

.item__posting {
  margin: var(--space-2) 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.item__memo {
  margin: var(--space-2) 0 0;
  font-size: var(--font-size-sm);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.item__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-3);
}
</style>
