<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AiQuotaNotice from '@/components/ai/AiQuotaNotice.vue'
import AiStatus from '@/components/ai/AiStatus.vue'
import { AI_STAGES } from '@/utils/aiWaitStages'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSelect from '@/components/common/BaseSelect.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import ProposalCard from '@/components/experiment/ProposalCard.vue'
import LoadError from '@/components/record/LoadError.vue'
import { useExperimentProposals } from '@/features/experiment/composables/useExperimentProposals'

// S-12 실험 제안(AI 실험 제안). 직무 선택·AI 요청·제안 읽기는 useExperimentProposals 가 맡고 이 파일은 화면을 조립한다.
// S-10 "실험 제안으로 →"가 ?jobRoleId= 로 직무를 넘기면 그 직무가 미리 골라진다. S-22 "이 역량 채우기"는 고른 역량도 안내로 보여 준다.
const router = useRouter()
const page = useExperimentProposals()
const {
  ai,
  aiError,
  aiJobId,
  jobRoleId,
  competencyHint,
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

// 직무 칸 도움말은 행 밖(아래)에 둔다. 선택칸 아래에 붙이면 행이 커져 items-end 인 버튼이 선택칸에서 떨어진다.
const roleHint = computed(() => {
  if (rolesError.value) return '직무 목록을 불러오지 못했어요. 새로고침한 뒤 다시 골라 주세요.'
  return jobRoleId.value ? '' : '제안받을 직무를 먼저 골라 주세요.'
})
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BasePageHeader title="실험 제안" />

    <BaseCard padding="sm" gap="tight">
      <div class="flex flex-wrap items-end gap-4">
        <div class="w-55 shrink-0">
          <!-- 제안을 받는 동안에는 직무를 못 바꾸게 한다. 바꾸면 이전 직무의 제안이 새 직무 이름 아래 뜬다. -->
          <BaseSelect
            :model-value="jobRoleId"
            :disabled="busy"
            label="직무"
            :aria-describedby="roleHint ? 'proposal-role-hint' : undefined"
            @update:model-value="page.onRoleChange"
          >
            <option value="" disabled>직무를 골라 주세요</option>
            <option v-for="role in roles" :key="role.id" :value="String(role.id)">
              {{ role.name }}
            </option>
          </BaseSelect>
        </div>
        <div class="flex min-w-40 flex-1 flex-col gap-1">
          <p class="text-xs font-semibold text-ink-muted">기준</p>
          <p class="text-body-md font-semibold text-ink">{{ basis }}</p>
        </div>
        <div class="flex flex-col items-start gap-1">
          <AiQuotaNotice />
          <BaseButton
            :variant="proposalsLoaded || ai.status.value !== 'idle' ? 'secondary' : 'primary'"
            :loading="busy"
            loading-text="제안 받는 중…"
            :disabled="proposalsLoading || !jobRoleId"
            @click="page.requestProposals"
          >
            {{ proposalsLoaded || ai.status.value !== 'idle' ? '다시 제안 받기' : 'AI 제안 받기' }}
          </BaseButton>
        </div>
      </div>
      <p v-if="roleHint" id="proposal-role-hint" class="text-xs text-text-muted">{{ roleHint }}</p>
      <p v-if="competencyHint" class="text-sm text-ink-soft" role="status">
        경험 공백에서 고른 역량: <strong class="text-ink">{{ competencyHint.name }}</strong
        >. 제안은 직무 기준으로 받아요. 이 역량을 채우는 실험을 골라 보세요.
      </p>
    </BaseCard>

    <AiStatus
      :status="ai.status.value"
      :error="aiError"
      feature="EXPERIMENT"
      :stages="AI_STAGES.experiment"
      cancelable
      :resumable="ai.stoppedWaiting.value"
      @retry="ai.retry()"
      @cancel="ai.cancel()"
      @resume="ai.resume()"
    >
      AI 제안이 안 돼도
      <RouterLink class="text-primary-600" :to="writeLink">직접 작성하기</RouterLink>로 실험을 만들
      수 있어요.
    </AiStatus>

    <BaseSkeletonArea v-if="proposalsLoading" class="grid gap-5 lg:grid-cols-2">
      <BaseSkeleton v-for="n in 2" :key="n" shape="block" size-class="h-118" />
    </BaseSkeletonArea>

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
        variant="secondary"
        @click="page.openSaved(aiJobId)"
      >
        다시 시도
      </BaseButton>
      <BaseButton
        v-else
        variant="secondary"
        :disabled="!jobRoleId"
        :loading="busy"
        loading-text="제안 받는 중…"
        @click="page.requestProposals"
      >
        새로 받기
      </BaseButton>
    </LoadError>

    <BaseEmpty
      v-else-if="proposalsLoaded && proposals.length === 0"
      message="이번에는 맞는 제안을 만들지 못했어요."
    >
      <BaseButton
        :disabled="!jobRoleId"
        :loading="busy"
        loading-text="제안 받는 중…"
        @click="page.requestProposals"
      >
        다시 제안 받기
      </BaseButton>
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
      <BaseButton variant="create" :to="writeLink">직접 작성하기</BaseButton>
    </div>
  </div>
</template>
