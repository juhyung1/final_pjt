<script setup lang="ts">
import { computed } from 'vue'
import { BUDGET_MAX, BUDGET_MIN, TASK_MAX } from '@/api/experiments'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseInput from '@/components/common/BaseInput.vue'
import BaseTextarea from '@/components/common/BaseTextarea.vue'
import { useProposalAccept } from '@/features/experiment/composables/useProposalAccept'
import type { Experiment, Proposal } from '@/types/experiment'
import ProposalEvidenceList from './ProposalEvidenceList.vue'

// S-12 제안 카드 하나. 입력값과 수락 요청(Idempotency-Key 포함)은 useProposalAccept 가 맡는다.
interface Props {
  proposal: Proposal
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

// 값이 있는 것만 보여 준다.
const facts = computed(() =>
  [
    { label: '제안 이유', value: props.proposal.reason },
    { label: '결과물', value: props.proposal.expectedOutput },
    { label: '판단 기준', value: props.proposal.criterion },
  ].filter((fact) => fact.value),
)
</script>

<template>
  <BaseCard as="article">
    <form class="flex flex-col gap-3" novalidate @submit.prevent="accept">
      <p v-if="proposal.jobRoleName" class="text-body-sm font-medium text-primary-ink">
        {{ proposal.jobRoleName }}
      </p>

      <div
        v-if="formError"
        class="rounded-row border border-danger-line bg-white p-3 text-body-sm text-danger-ink"
        role="alert"
      >
        {{ formError }}
      </div>
      <p v-if="accepted" class="rounded-row bg-primary-soft p-3 text-body-sm" role="status">
        이미 수락한 제안이에요.
        <RouterLink
          class="text-primary"
          :to="{ name: 'ExperimentDetail', params: { id: proposal.experimentId } }"
        >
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
      <div class="max-w-40">
        <BaseInput
          v-model="form.budgetMinutes"
          label="시간(분)"
          type="number"
          inputmode="numeric"
          :min="BUDGET_MIN"
          :max="BUDGET_MAX"
          step="5"
          :disabled="accepted"
          :error="fieldErrors.budgetMinutes"
        />
      </div>

      <dl class="m-0 flex flex-col gap-2 text-body-sm">
        <div v-for="fact in facts" :key="fact.label" class="flex flex-wrap gap-x-3 gap-y-1">
          <dt class="min-w-20 text-ink-muted">{{ fact.label }}</dt>
          <dd class="m-0 min-w-48 flex-1 break-words">{{ fact.value }}</dd>
        </div>
      </dl>

      <ProposalEvidenceList :evidence="proposal.evidence" />

      <div class="flex justify-end">
        <BaseButton type="submit" :loading="submitting" :disabled="accepted">
          {{ changed ? '수정해서 수락' : '이대로 수락' }}
        </BaseButton>
      </div>
    </form>
  </BaseCard>
</template>
