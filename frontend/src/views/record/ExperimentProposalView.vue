<script setup lang="ts">
import { useRouter } from 'vue-router'
import AiStatus from '@/components/ai/AiStatus.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import ProposalCard from '@/components/experiment/ProposalCard.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useExperimentProposals } from '@/features/experiment/composables/useExperimentProposals'

// S-12 실험 제안(AI 실험 제안). 직무 선택·AI 요청·제안 읽기는 useExperimentProposals 가 맡고 이 파일은 화면을 조립한다.
// S-10 "실험 제안 받기 →"가 ?jobRoleId= 로 직무를 넘기면 그 직무가 미리 골라진다.
const router = useRouter()
const page = useExperimentProposals()
const {
  ai,
  aiError,
  aiJobId,
  jobRoleId,
  roles,
  rolesError,
  busy,
  proposals,
  availableMinutes,
  proposalsLoading,
  proposalsLoaded,
  proposalsError,
  writeLink,
  basis,
} = page
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BasePageHeader
      eyebrow="실험 · AI 제안"
      title="실험 제안"
      description="내 가용 시간에 맞는 실험 1-2개를 받아, 고쳐서 수락해요."
    />

    <BaseCard padding="sm" gap="md">
      <div class="flex flex-wrap items-end gap-4">
        <div class="w-55 shrink-0">
          <!-- 제안을 받는 동안에는 직무를 못 바꾸게 한다. 바꾸면 이전 직무의 제안이 새 직무 이름 아래 뜬다. -->
          <BaseSelect
            :model-value="jobRoleId"
            :disabled="busy"
            label="직무"
            :hint="
              rolesError
                ? '직무 목록을 불러오지 못했어요. 새로고침한 뒤 다시 골라 주세요.'
                : jobRoleId
                  ? ''
                  : '제안받을 직무를 먼저 골라 주세요.'
            "
            @update:model-value="page.onRoleChange"
          >
            <option value="" disabled>직무를 골라 주세요</option>
            <option v-for="role in roles" :key="role.id" :value="String(role.id)">
              {{ role.name }}
            </option>
          </BaseSelect>
        </div>
        <div class="flex min-w-0 flex-1 flex-col gap-1">
          <p class="text-xs font-semibold text-ink-muted">기준</p>
          <p class="text-body-md font-semibold text-ink">{{ basis }}</p>
        </div>
        <BaseButton
          :variant="proposalsLoaded || ai.status.value !== 'idle' ? 'outline' : 'primary'"
          size="frame"
          :loading="busy"
          :disabled="proposalsLoading || !jobRoleId"
          @click="page.requestProposals"
        >
          {{ proposalsLoaded || ai.status.value !== 'idle' ? '다시 제안 받기' : 'AI 제안 받기' }}
        </BaseButton>
      </div>
    </BaseCard>

    <AiStatus :status="ai.status.value" :error="aiError" @retry="ai.retry()">
      AI 제안이 안 돼도
      <RouterLink class="text-primary-600" :to="writeLink">직접 작성</RouterLink>
      할 수 있어요.
    </AiStatus>

    <div v-if="proposalsLoading" class="flex justify-center p-8"><BaseSpinner size="lg" /></div>

    <LoadError
      v-else-if="proposalsError"
      :message="
        proposalsError.status === 404
          ? '이 제안을 찾을 수 없어요. 새로 받아 볼까요?'
          : proposalsError.message
      "
      :request-id="proposalsError.requestId"
    >
      <BaseButton
        v-if="proposalsError.status !== 404 && aiJobId"
        variant="outline"
        size="frame"
        @click="page.loadProposals(aiJobId)"
      >
        다시 시도
      </BaseButton>
      <BaseButton
        v-else
        variant="outline"
        size="frame"
        :disabled="!jobRoleId"
        @click="page.requestProposals"
      >
        새로 받기
      </BaseButton>
    </LoadError>

    <BaseEmpty
      v-else-if="proposalsLoaded && proposals.length === 0"
      message="이번에는 맞는 제안을 만들지 못했어요."
    >
      <BaseButton size="frame" :disabled="!jobRoleId" @click="page.requestProposals"
        >다시 제안 받기</BaseButton
      >
    </BaseEmpty>

    <ul v-else-if="proposals.length" class="m-0 grid list-none gap-5 p-0 lg:grid-cols-2">
      <li v-for="(proposal, i) in proposals" :key="proposal.id" class="flex">
        <ProposalCard
          class="w-full"
          :index="i + 1"
          :proposal="proposal"
          :available-minutes="availableMinutes"
          @accepted="page.onAccepted"
          @forbidden="router.push('/')"
        />
      </li>
    </ul>

    <div class="flex items-center gap-2.5 text-sm text-ink-soft">
      직접 정하고 싶다면
      <BaseButton variant="outline" size="frame" :to="writeLink">직접 작성하기</BaseButton>
    </div>
  </div>
</template>
