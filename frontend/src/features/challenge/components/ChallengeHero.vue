<script setup lang="ts">
import BaseChip from '@/components/common/BaseChip.vue'
import ChallengeImage from '@/components/challenge/ChallengeImage.vue'
import ChallengePeriodBadge from '@/components/challenge/ChallengePeriodBadge.vue'
import type { ChallengeDetail } from '@/types/challenge'
import ChallengeFacts from './ChallengeFacts.vue'

// S-27 상세 위쪽: 이미지, 기간 배지, 제목, 직무·기간·목표, 설명.
interface Props {
  challenge: ChallengeDetail
  isJoined: boolean
}

defineProps<Props>()
</script>

<template>
  <article class="overflow-hidden rounded-card border border-line-card bg-white">
    <ChallengeImage :src="challenge.imageUrl" :alt="`${challenge.title} 챌린지 이미지`" />
    <div class="flex flex-col gap-3 px-5 py-4">
      <div class="flex flex-wrap items-center gap-2">
        <ChallengePeriodBadge :period="challenge.period" />
        <BaseChip v-if="isJoined" tone="success">참여 중</BaseChip>
      </div>
      <h1 class="font-heading text-title-md font-bold text-ink">{{ challenge.title }}</h1>
      <ChallengeFacts
        :job-role-name="challenge.jobRoleName"
        :start-date="challenge.startDate"
        :end-date="challenge.endDate"
        :target-count="challenge.targetCount"
      />
      <p v-if="challenge.description" class="whitespace-pre-line">{{ challenge.description }}</p>
    </div>
  </article>
</template>
