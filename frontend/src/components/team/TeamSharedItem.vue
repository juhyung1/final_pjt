<script setup>
import { computed, ref, useId } from 'vue'
import { toApiError } from '@/api/http'
import {
  FEEDBACK_MAX,
  canWriteFeedback,
  createFeedback,
  deleteFeedback,
  listFeedbacks,
  teamErrorMessage,
  validateFeedbackBody,
} from '@/api/teams'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseConfirm from '@/components/base/BaseConfirm.vue'
import BaseSpinner from '@/components/base/BaseSpinner.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'
import CompetencyTagList from '@/components/record/CompetencyTagList.vue'
import ExperienceTypeBadge from '@/components/record/ExperienceTypeBadge.vue'
import LoadError from '@/components/record/LoadError.vue'
import FeedbackList from './FeedbackList.vue'

// S-30 공유된 작업 한 줄. 펼치면 피드백 목록과 입력이 보인다(펼치기는 버튼이라 Tab·Enter 로 연다).
// 팀원에게는 한 일·날짜·종류·역량 태그만 보인다. 체크인·결과물 링크는 서버가 보내지 않는다.
// 내 작업에는 피드백을 쓸 수 없다(서버 403 OWN_EXPERIENCE). 대신 안내를 보이고 채택은 S-08 에서 한다.
const props = defineProps({
  share: { type: Object, required: true },
})
const emit = defineEmits(['count-changed'])

const panelId = useId()
const open = ref(false)
const loading = ref(false)
const loadError = ref(null)
const items = ref(null) // null = 아직 안 불러옴
const loadedFor = ref(null)

const writable = computed(() => canWriteFeedback(props.share))
const count = computed(() => items.value?.length ?? props.share.feedbackCount)

let seq = 0
async function load() {
  const mySeq = ++seq
  loading.value = true
  loadError.value = null
  try {
    const data = await listFeedbacks(props.share.experienceId)
    if (mySeq !== seq) return
    items.value = data.items
  } catch (e) {
    if (mySeq !== seq) return
    loadError.value = toApiError(e)
  } finally {
    if (mySeq === seq) loading.value = false
  }
}

function toggle() {
  open.value = !open.value
  if (open.value && loadedFor.value !== props.share.experienceId) {
    loadedFor.value = props.share.experienceId
    load()
  }
}

// --- 피드백 쓰기 ---
const draft = ref('')
const draftError = ref('')
const saving = ref(false)

async function onSubmit() {
  if (saving.value) return
  draftError.value = validateFeedbackBody(draft.value)
  if (draftError.value) return
  saving.value = true
  try {
    const created = await createFeedback(props.share.experienceId, draft.value)
    items.value = [...(items.value ?? []), created]
    draft.value = ''
    emit('count-changed', props.share.experienceId, items.value.length)
  } catch (e) {
    const err = toApiError(e)
    draftError.value = teamErrorMessage(err)
    // 공유가 꺼졌거나 팀을 나갔으면 목록을 다시 불러 사실대로 보인다
    if (err.status === 404) load()
  } finally {
    saving.value = false
  }
}

// --- 피드백 삭제 (쓴 사람만) ---
const removeTarget = ref(null)
const removeOpen = ref(false)
const removing = ref(false)
const removeError = ref('')

function askRemove(item) {
  removeTarget.value = item
  removeError.value = ''
  removeOpen.value = true
}

async function onRemove() {
  if (removing.value || !removeTarget.value) return
  const target = removeTarget.value
  removing.value = true
  removeError.value = ''
  try {
    await deleteFeedback(target.id)
    items.value = (items.value ?? []).filter((item) => item.id !== target.id)
    removeOpen.value = false
    emit('count-changed', props.share.experienceId, items.value.length)
  } catch (e) {
    const err = toApiError(e)
    if (err.status === 404) {
      // 이미 지워졌다. 목적은 이룬 셈이라 목록을 다시 받는다.
      removeOpen.value = false
      load()
    } else {
      removeError.value = teamErrorMessage(err)
    }
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <li class="share">
    <div class="share__head">
      <p class="share__meta">
        <span class="share__owner">{{ share.mine ? '나' : share.owner.nickname }}</span>
        <time :datetime="share.doneDate">{{ share.doneDate }}</time>
        <ExperienceTypeBadge v-if="share.type" :type="share.type" />
      </p>
      <p class="share__task">{{ share.task }}</p>
      <CompetencyTagList :tags="share.competencies" />
    </div>

    <button
      type="button"
      class="share__toggle"
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="toggle"
    >
      <span>{{ open ? '접기' : '펼치기' }}</span>
      <span class="share__count">피드백 {{ count }}</span>
    </button>

    <div v-show="open" :id="panelId" class="share__panel">
      <div v-if="loading && items === null" class="share__center"><BaseSpinner /></div>
      <LoadError v-else-if="loadError" :message="loadError.status === 404 ? teamErrorMessage(loadError) : loadError.message" :request-id="loadError.requestId">
        <BaseButton variant="secondary" size="sm" @click="load">다시 시도</BaseButton>
      </LoadError>
      <template v-else-if="items !== null">
        <p v-if="items.length === 0" class="share__empty">아직 피드백이 없어요.</p>
        <FeedbackList v-else :items="items" @delete="askRemove" />

        <form v-if="writable" class="share__form" novalidate @submit.prevent="onSubmit">
          <BaseTextarea
            v-model="draft"
            label="피드백 남기기"
            rows="3"
            :maxlength="FEEDBACK_MAX"
            :hint="`${draft.length} / ${FEEDBACK_MAX}`"
            :error="draftError"
          />
          <BaseButton type="submit" size="sm" :loading="saving">등록</BaseButton>
        </form>
        <p v-else class="share__own">
          내 작업이에요. 피드백은 팀원이 남기고, 채택은
          <RouterLink :to="{ name: 'ExperienceDetail', params: { id: share.experienceId } }">내 경험 기록</RouterLink>에서 해요.
        </p>
      </template>
    </div>

    <BaseConfirm
      v-model="removeOpen"
      title="피드백을 지울까요?"
      message="지운 피드백은 되돌릴 수 없어요. 채택된 피드백이면 채택도 함께 사라져요."
      confirm-label="삭제"
      danger
      :loading="removing"
      :error="removeError"
      @confirm="onRemove"
    />
  </li>
</template>

<style scoped>
.share {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-surface);
  list-style: none;
}

.share__head {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.share__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.share__owner {
  font-weight: var(--font-weight-medium);
  color: var(--color-text);
}

.share__task {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.share__toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  min-height: var(--control-height);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-link);
  font: inherit;
  cursor: pointer;
}

.share__toggle:hover {
  background: var(--color-neutral-50);
}

.share__toggle:focus-visible {
  outline: 2px solid var(--color-focus);
  outline-offset: 2px;
}

.share__count {
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}

.share__panel {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.share__center {
  display: flex;
  justify-content: center;
  padding: var(--space-4);
}

.share__empty,
.share__own {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}

.share__form {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-2);
}

.share__form :deep(.field) {
  align-self: stretch;
}
</style>
