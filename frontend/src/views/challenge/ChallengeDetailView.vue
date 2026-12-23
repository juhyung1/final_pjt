<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseBackLink from '@/components/common/BaseBackLink.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import ChallengeDetailSkeleton from '@/features/challenge/components/ChallengeDetailSkeleton.vue'
import LoadError from '@/components/record/LoadError.vue'
import ChallengeCertifyCard from '@/features/challenge/components/ChallengeCertifyCard.vue'
import ChallengeCertList from '@/features/challenge/components/ChallengeCertList.vue'
import ChallengeHero from '@/features/challenge/components/ChallengeHero.vue'
import ChallengeRecordCard from '@/features/challenge/components/ChallengeRecordCard.vue'
import { useChallengeDetail } from '@/features/challenge/composables/useChallengeDetail'
import { cn } from '@/utils/cn'

// S-27 챌린지 상세. 참여·취소와 달성도(위쪽), 인증하기·기록 현황 달력(두 칸), 인증 내역(전체 너비)을 한 화면에서 한다.
// 상태와 요청은 useChallengeDetail 이 맡고 이 파일은 화면을 조립한다.
const router = useRouter()
const detail = useChallengeDetail()
const { challenge, error, actionError, notice, certify } = detail
const { activityType, selected } = certify
</script>

<template>
  <div class="flex flex-col gap-6">
    <BaseBackLink :to="{ name: 'ChallengeList' }">챌린지 목록</BaseBackLink>

    <ChallengeDetailSkeleton v-if="detail.loading.value && !challenge" />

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
      <ChallengeHero
        :challenge="challenge"
        :is-joined="detail.joined.value"
        :progress="detail.progress.value"
        :busy-key="detail.busyKey.value"
        :is-busy="detail.busy.value"
        @join="detail.onJoin"
        @leave="detail.onLeave"
      />

      <p
        v-if="actionError || notice"
        :class="
          cn(
            'rounded-md px-4 py-3 text-sm',
            actionError
              ? 'border border-danger-line bg-white text-danger-ink'
              : 'bg-primary-50 text-primary-800',
          )
        "
        :role="actionError ? 'alert' : 'status'"
      >
        {{ actionError || notice }}
      </p>

      <!-- 기록 현황(달력)이 길어서, 인증 내역을 인증하기 아래에 둬 두 열의 길이를 맞춘다 -->
      <div
        class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:grid-rows-[auto_1fr] lg:items-start"
      >
        <div class="min-w-0">
          <ChallengeCertifyCard
            v-model:activity-type="activityType"
            v-model:selected="selected"
            :locked-reason="detail.lockedReason.value"
            :can-certify="detail.canCertify.value"
            :start-date="challenge.startDate"
            :end-date="challenge.endDate"
            :is-busy="detail.busy.value"
            :busy-key="detail.busyKey.value"
            :options="certify.options.value"
            :is-loading="certify.candidatesLoading.value"
            :load-error="certify.candidatesError.value"
            @submit="detail.onCertify"
            @retry="certify.loadCandidates"
          />
        </div>
        <div v-if="detail.joined.value && detail.record.value" class="min-w-0 lg:row-span-2">
          <ChallengeRecordCard
            :record="detail.record.value"
            :weeks="detail.weeks.value"
            :today="detail.today.value"
          />
        </div>
        <ChallengeCertList
          v-if="detail.joined.value && detail.participation.value"
          class="min-w-0"
          :certifications="detail.participation.value.certifications"
          :can-certify="detail.canCertify.value"
          :is-busy="detail.busy.value"
          @open-checkin="detail.openCheckin"
          @uncertify="detail.onUncertify"
        />
      </div>
    </template>
  </div>
</template>
