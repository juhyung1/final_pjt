<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseSpinner from '@/components/common/BaseSpinner.vue'
import LoadError from '@/components/record/LoadError.vue'
import ChallengeCertifyCard from '@/features/challenge/components/ChallengeCertifyCard.vue'
import ChallengeCertList from '@/features/challenge/components/ChallengeCertList.vue'
import ChallengeHero from '@/features/challenge/components/ChallengeHero.vue'
import ChallengeJoinCard from '@/features/challenge/components/ChallengeJoinCard.vue'
import ChallengeProgressCard from '@/features/challenge/components/ChallengeProgressCard.vue'
import ChallengeRecordCard from '@/features/challenge/components/ChallengeRecordCard.vue'
import { useChallengeDetail } from '@/features/challenge/composables/useChallengeDetail'
import { cn } from '@/utils/cn'

// S-27 챌린지 상세. 참여·취소, 달성도 막대, 기록 현황(JL13), 체크인·실험 인증과 인증 내역을 한 화면에서 한다.
// 상태와 요청은 useChallengeDetail 이 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const detail = useChallengeDetail()
const { challenge, error, actionError, notice, certify } = detail
const { activityType, selected } = certify
</script>

<template>
  <div class="mx-auto flex w-full max-w-190 flex-col gap-4">
    <RouterLink class="self-start text-body-sm text-primary" :to="{ name: 'ChallengeList' }">
      ← 챌린지 목록
    </RouterLink>

    <div v-if="detail.loading.value && !challenge" class="flex justify-center p-6">
      <BaseSpinner size="lg" />
    </div>

    <LoadError
      v-else-if="detail.notFound.value"
      message="챌린지를 찾을 수 없어요."
      :request-id="error?.requestId"
    >
      <BaseButton variant="secondary" @click="router.push({ name: 'ChallengeList' })">
        챌린지 목록으로
      </BaseButton>
    </LoadError>

    <LoadError v-else-if="error" :message="error.message" :request-id="error.requestId">
      <BaseButton variant="secondary" @click="detail.load()">다시 시도</BaseButton>
    </LoadError>

    <template v-else-if="challenge">
      <ChallengeHero :challenge="challenge" :is-joined="detail.joined.value" />

      <p
        v-if="actionError || notice"
        :class="
          cn(
            'rounded-row px-4 py-3 text-body-sm',
            actionError
              ? 'border border-danger-line bg-white text-danger-ink'
              : 'bg-primary-soft text-primary-ink',
          )
        "
        :role="actionError ? 'alert' : 'status'"
      >
        {{ actionError || notice }}
      </p>

      <ChallengeJoinCard
        :is-joined="detail.joined.value"
        :period="detail.period.value"
        :busy-key="detail.busyKey.value"
        :is-busy="detail.busy.value"
        @join="detail.onJoin"
        @leave="detail.onLeave"
      />

      <ChallengeProgressCard
        v-if="detail.joined.value && detail.progress.value"
        :progress="detail.progress.value"
      />

      <ChallengeRecordCard
        v-if="detail.joined.value && detail.record.value"
        :record="detail.record.value"
        :weeks="detail.weeks.value"
        :today="detail.today.value"
      />

      <ChallengeCertifyCard
        v-model:activity-type="activityType"
        v-model:selected="selected"
        :locked-reason="detail.lockedReason.value"
        :can-certify="detail.canCertify.value"
        :is-busy="detail.busy.value"
        :busy-key="detail.busyKey.value"
        :options="certify.options.value"
        :is-loading="certify.candidatesLoading.value"
        :load-error="certify.candidatesError.value"
        @submit="detail.onCertify"
        @retry="certify.loadCandidates"
      />

      <ChallengeCertList
        v-if="detail.joined.value && detail.participation.value"
        :certifications="detail.participation.value.certifications"
        :can-certify="detail.canCertify.value"
        :is-busy="detail.busy.value"
        @open-checkin="detail.openCheckin"
        @uncertify="detail.onUncertify"
      />
    </template>
  </div>
</template>
