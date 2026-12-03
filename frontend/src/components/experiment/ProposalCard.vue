<script setup>
import { computed, reactive, ref, useId } from 'vue'
import { fieldErrorMap, toApiError } from '@/api/http'
import {
  acceptProposal,
  BUDGET_MAX,
  BUDGET_MIN,
  PROPOSAL_EVIDENCE_TYPES,
  TASK_MAX,
  validatePlan,
} from '@/api/experiments'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseInput from '@/components/base/BaseInput.vue'
import BaseTextarea from '@/components/base/BaseTextarea.vue'

// S-12 제안 카드 하나. 할 일·시간을 카드 안에서 고칠 수 있고, 고쳤으면 "수정해서 수락", 아니면 "이대로 수락"이다.
// 수락 요청에는 Idempotency-Key 를 붙인다. 응답이 끊겨 다시 눌러도 같은 키로 보내서 실험이 둘이 되지 않는다.
const props = defineProps({
  proposal: { type: Object, required: true },
})

const emit = defineEmits(['accepted', 'forbidden'])

const evidenceId = useId()
const form = reactive({
  task: props.proposal.task,
  budgetMinutes: String(props.proposal.budgetMinutes ?? ''),
})
const fieldErrors = ref({})
const formError = ref('')
const submitting = ref(false)
const evidenceOpen = ref(false)
let idempotencyKey = null

// 이미 수락한 제안(응답에 실험 id 가 있다)은 다시 수락하지 않고 만든 실험으로 보낸다.
const accepted = computed(() => props.proposal.experimentId != null)

const changed = computed(
  () =>
    form.task.trim() !== props.proposal.task ||
    form.budgetMinutes.trim() !== String(props.proposal.budgetMinutes ?? ''),
)

async function onAccept() {
  if (submitting.value || accepted.value) return
  formError.value = ''
  const edits = changed.value
    ? { task: form.task.trim(), budgetMinutes: Number(form.budgetMinutes) }
    : undefined
  if (edits) {
    const problems = validatePlan(edits)
    if (problems.length) {
      fieldErrors.value = fieldErrorMap(problems)
      formError.value = '입력한 내용을 확인해 주세요.'
      return
    }
  }
  fieldErrors.value = {}

  idempotencyKey ??= crypto.randomUUID()
  submitting.value = true
  try {
    const experiment = await acceptProposal(props.proposal.id, idempotencyKey, edits)
    emit('accepted', experiment)
  } catch (e) {
    const err = toApiError(e)
    // 서버가 분명히 거절했으면(4xx) 다음에는 새 키로 보낸다. 응답이 끊겼거나 서버 오류면 같은 키를 쓴다.
    if (err.status >= 400 && err.status < 500) idempotencyKey = null
    if (err.status === 403) {
      emit('forbidden')
      return
    }
    fieldErrors.value = fieldErrorMap(err.fieldErrors)
    const loose = err.fieldErrors.filter((f) => !['task', 'budgetMinutes'].includes(f.field))
    formError.value =
      err.status === 400 && err.fieldErrors.length && loose.length === 0
        ? '입력한 내용을 확인해 주세요.'
        : [err.message, ...loose.map((f) => f.reason)].join(' ')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <BaseCard as="article" class="proposal">
    <form class="proposal__form" novalidate @submit.prevent="onAccept">
      <p v-if="proposal.jobRoleName" class="proposal__role">{{ proposal.jobRoleName }}</p>

      <div v-if="formError" class="proposal__error" role="alert">{{ formError }}</div>
      <p v-if="accepted" class="proposal__done" role="status">
        이미 수락한 제안이에요.
        <RouterLink :to="{ name: 'ExperimentDetail', params: { id: proposal.experimentId } }">
          만든 실험 보기
        </RouterLink>
      </p>

      <BaseTextarea
        v-model="form.task"
        label="할 일"
        rows="2"
        :disabled="accepted"
        :maxlength="TASK_MAX"
        :error="fieldErrors.task"
      />
      <BaseInput
        v-model="form.budgetMinutes"
        class="proposal__minutes"
        label="시간(분)"
        type="number"
        inputmode="numeric"
        :min="BUDGET_MIN"
        :max="BUDGET_MAX"
        step="5"
        :disabled="accepted"
        :error="fieldErrors.budgetMinutes"
      />

      <dl class="proposal__facts">
        <div v-if="proposal.reason">
          <dt>제안 이유</dt>
          <dd>{{ proposal.reason }}</dd>
        </div>
        <div v-if="proposal.expectedOutput">
          <dt>결과물</dt>
          <dd>{{ proposal.expectedOutput }}</dd>
        </div>
        <div v-if="proposal.criterion">
          <dt>판단 기준</dt>
          <dd>{{ proposal.criterion }}</dd>
        </div>
      </dl>

      <div class="proposal__evidence">
        <p>
          근거 {{ proposal.evidence.length }}건
          <button
            v-if="proposal.evidence.length"
            type="button"
            class="proposal__toggle"
            :aria-expanded="evidenceOpen"
            :aria-controls="evidenceId"
            @click="evidenceOpen = !evidenceOpen"
          >
            {{ evidenceOpen ? '접기' : '보기' }}
          </button>
        </p>
        <ul v-if="evidenceOpen" :id="evidenceId" class="proposal__evidence-list">
          <li v-for="item in proposal.evidence" :key="item.key">
            <RouterLink
              v-if="item.experienceId != null"
              :to="{ name: 'ExperienceDetail', params: { id: item.experienceId } }"
            >
              {{ item.title || `경험 기록 ${item.experienceId}` }}
            </RouterLink>
            <RouterLink
              v-else-if="item.postingId != null"
              :to="{ name: 'PostingDetail', params: { id: item.postingId } }"
            >
              {{ item.title || `공고 ${item.postingId}` }}
            </RouterLink>
            <span v-else>{{ item.title }}</span>
            <span v-if="PROPOSAL_EVIDENCE_TYPES[item.sourceType]" class="proposal__evidence-type">
              ({{ PROPOSAL_EVIDENCE_TYPES[item.sourceType] }})
            </span>
          </li>
        </ul>
      </div>

      <div class="proposal__actions">
        <BaseButton type="submit" :loading="submitting" :disabled="accepted">
          {{ changed ? '수정해서 수락' : '이대로 수락' }}
        </BaseButton>
      </div>
    </form>
  </BaseCard>
</template>

<style scoped>
.proposal__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.proposal__role {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-primary-700);
}

.proposal__error {
  padding: var(--space-3);
  background: var(--color-danger-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  color: var(--color-danger-600);
}

.proposal__done {
  padding: var(--space-3);
  background: var(--color-primary-50);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
}

.proposal__evidence-type {
  color: var(--color-text-muted);
}

.proposal__minutes {
  max-width: 10rem;
}

.proposal__facts {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  font-size: var(--font-size-sm);
}

.proposal__facts > div {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1) var(--space-3);
}

.proposal__facts dt {
  min-width: 5rem;
  color: var(--color-text-muted);
}

.proposal__facts dd {
  flex: 1 1 12rem;
  margin: 0;
  overflow-wrap: anywhere;
}

.proposal__evidence {
  font-size: var(--font-size-sm);
}

.proposal__toggle {
  margin-left: var(--space-2);
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-link);
  text-decoration: underline;
}

.proposal__evidence-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin-top: var(--space-2);
  padding-left: var(--space-4);
  list-style: disc;
}

.proposal__actions {
  display: flex;
  justify-content: flex-end;
}
</style>
