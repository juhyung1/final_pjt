<script setup lang="ts">
import { useRouter } from 'vue-router'
import AiStatus from '@/components/ai/AiStatus.vue'
import { AI_STAGES } from '@/utils/aiWaitStages'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseEmpty from '@/components/common/BaseEmpty.vue'
import BasePageHeader from '@/components/common/BasePageHeader.vue'
import BaseSkeleton from '@/components/common/BaseSkeleton.vue'
import BaseSkeletonArea from '@/components/common/BaseSkeletonArea.vue'
import ProposalCard from '@/components/experiment/ProposalCard.vue'
import ProposalRequestBar from '@/components/experiment/ProposalRequestBar.vue'
import LoadError from '@/components/record/LoadError.vue'
import { cn } from '@/utils/cn'
import { useExperimentProposals } from '@/features/experiment/composables/useExperimentProposals'
import { useProposalSources } from '@/features/experiment/composables/useProposalSources'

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
// 카드의 분류(역량 이름)와 공고 근거의 이름은 제안 응답에 없어서 따로 읽는다.
const { competencyOf, postingNames } = useProposalSources(proposals)
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <BasePageHeader title="실험 제안" />

    <ProposalRequestBar
      :job-role-id="jobRoleId"
      :roles="roles"
      :roles-error="rolesError"
      :basis="basis"
      :competency-name="competencyHint?.name"
      :busy="busy"
      :disabled="proposalsLoading || !jobRoleId"
      :requested="proposalsLoaded || ai.status.value !== 'idle'"
      :write-link="writeLink"
      @role-change="page.onRoleChange"
      @request="page.requestProposals"
    />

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
      <RouterLink class="text-primary-600" :to="writeLink">직접 정하기</RouterLink>로 실험을 만들 수
      있어요.
    </AiStatus>

    <!-- 제안 두 개는 상자 하나에 담긴다. 넓은 화면은 나란히, 좁은 화면은 위아래. -->
    <BaseSkeletonArea v-if="proposalsLoading">
      <BaseSkeleton shape="block" size-class="h-284 lg:h-147" />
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
        loading-text="제안 받는 중"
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
        loading-text="제안 받는 중"
        @click="page.requestProposals"
      >
        다시 제안 받기
      </BaseButton>
    </BaseEmpty>

    <!-- 제안은 상자 하나에 나란히 두고 사이에 줄만 긋는다(목업 proposals.html) -->
    <ul
      v-else-if="proposals.length"
      :class="
        cn(
          'm-0 grid list-none divide-y divide-line-card rounded-lg border border-line-card bg-surface p-0',
          proposals.length > 1 && 'lg:grid-cols-2 lg:divide-x lg:divide-y-0',
        )
      "
    >
      <li v-for="(proposal, i) in proposals" :key="proposal.id" class="flex min-w-0">
        <ProposalCard
          class="w-full"
          :index="i + 1"
          :proposal="proposal"
          :available-minutes="availableMinutes"
          :competency="competencyOf(proposal)"
          :posting-names="postingNames"
          @accepted="page.onAccepted"
          @forbidden="router.push('/')"
        />
      </li>
    </ul>
  </div>
</template>
