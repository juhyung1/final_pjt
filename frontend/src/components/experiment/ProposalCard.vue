<script setup lang="ts">
import { computed, ref } from 'vue'
import { BUDGET_MAX, BUDGET_MIN, TASK_MAX } from '@/api/experiments'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import { useProposalAccept } from '@/features/experiment/composables/useProposalAccept'
import type { Experiment, Proposal } from '@/types/experiment'
import ProposalEvidenceList from './ProposalEvidenceList.vue'

// S-12 제안 카드 하나(Figma "제안 / 제안 1": 안쪽 여백 24, 간격 14). 입력값과 수락 요청(Idempotency-Key 포함)은 useProposalAccept 가 맡는다.
// "이대로 수락"은 제안 그대로, "수정해서 수락"은 카드 안에서 고친 할 일·시간으로 수락한다. 고친 게 없으면 할 일 칸으로 포커스만 옮긴다.
interface Props {
  index: number
  proposal: Proposal
  availableMinutes: number | null
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'accepted', experiment: Experiment): void
  (e: 'forbidden'): void
}>()

const { form, fieldErrors, formError, submitting, accepted, changed, accept } = useProposalAccept(
  () => props.proposal,
  {
    onAccepted: (experiment) => emit('accepted', experiment),
    onForbidden: () => emit('forbidden'),
  },
)

const cardRef = ref<HTMLElement | null>(null)
function editAndAccept() {
  if (changed.value) accept()
  else cardRef.value?.querySelector('input')?.focus()
}

// 제안한 시간이 내 주간 가용 시간 안이면 "주 N분 안" 칩을 단다.
const withinBudget = computed(
  () =>
    props.availableMinutes !== null &&
    props.proposal.budgetMinutes !== null &&
    props.proposal.budgetMinutes <= props.availableMinutes,
)

// 값이 있는 것만 보여 준다.
const facts = computed(() =>
  [
    { label: '제안 이유', value: props.proposal.reason },
    { label: '판단 기준', value: props.proposal.criterion },
  ].filter((fact) => fact.value),
)
const FACT_LABEL = 'text-label font-semibold text-ink'
</script>

<template>
  <article
    ref="cardRef"
    class="flex min-w-0 flex-col gap-3.5 rounded-lg border border-line-card bg-surface p-6"
  >
    <div class="flex items-center gap-2">
      <h2 class="m-0 font-heading text-title-sm text-ink">제안 {{ index }}</h2>
      <BaseChip v-if="proposal.jobRoleName">{{ proposal.jobRoleName }}</BaseChip>
      <BaseChip v-if="withinBudget" tone="neutral" class="ml-auto"
        >주 {{ availableMinutes }}분 안</BaseChip
      >
    </div>

    <div
      v-if="formError"
      class="rounded-row border border-danger-line bg-danger-50 p-3 text-sm text-danger-ink"
      role="alert"
    >
      {{ formError }}
    </div>
    <p v-if="accepted" class="rounded-row bg-primary-50 p-3 text-sm" role="status">
      이미 수락한 제안이에요.
      <RouterLink
        class="text-primary-600"
        :to="{ name: 'ExperimentDetail', params: { id: proposal.experimentId } }"
      >
        만든 실험 보기
      </RouterLink>
    </p>

    <BaseInput
      v-model="form.task"
      label="할 일"
      :disabled="accepted"
      :maxlength="TASK_MAX"
      :error="fieldErrors.task"
    />

    <div class="flex items-start gap-3">
      <div class="w-32.5 shrink-0">
        <BaseInput
          v-model="form.budgetMinutes"
          label="시간"
          type="number"
          inputmode="numeric"
          suffix="분"
          :min="BUDGET_MIN"
          :max="BUDGET_MAX"
          step="5"
          :disabled="accepted"
          :error="fieldErrors.budgetMinutes"
        />
      </div>
      <div v-if="proposal.expectedOutput" class="flex min-w-0 flex-1 flex-col gap-1.5">
        <p :class="FACT_LABEL">기대 결과물</p>
        <p class="text-sm text-ink">{{ proposal.expectedOutput }}</p>
      </div>
    </div>

    <div v-for="fact in facts" :key="fact.label" class="flex flex-col gap-1">
      <p :class="FACT_LABEL">{{ fact.label }}</p>
      <p class="text-sm text-ink-soft">{{ fact.value }}</p>
    </div>

    <ProposalEvidenceList :evidence="proposal.evidence" />

    <div class="flex items-center justify-end gap-2">
      <BaseButton
        variant="outline"
        size="frame"
        :disabled="accepted || submitting"
        @click="editAndAccept"
      >
        수정해서 수락
      </BaseButton>
      <BaseButton size="frame" :loading="submitting" :disabled="accepted" @click="accept(true)">
        이대로 수락
      </BaseButton>
    </div>
  </article>
</template>
