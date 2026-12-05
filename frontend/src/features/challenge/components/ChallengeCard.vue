<script setup lang="ts">
import { goalReached } from '@/api/challengeStreak'
import BaseChip from '@/components/common/BaseChip.vue'
import ChallengeImage from '@/components/challenge/ChallengeImage.vue'
import ChallengePeriodBadge from '@/components/challenge/ChallengePeriodBadge.vue'
import type { ChallengeSummary } from '@/types/challenge'
import ChallengeFacts from './ChallengeFacts.vue'

// S-26 챌린지 카드. 카드 어디를 눌러도 상세(S-27)로 간다(제목 링크의 after 가상 요소를 카드 전체로 넓힌다).
interface Props {
  item: ChallengeSummary
}

defineProps<Props>()
</script>

<template>
  <article
    class="relative min-w-0 overflow-hidden rounded-card border border-line-card bg-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
  >
    <ChallengeImage :src="item.imageUrl" :alt="`${item.title} 챌린지 이미지`" />
    <div class="flex flex-col gap-2 p-4">
      <div class="flex flex-wrap items-center gap-2">
        <ChallengePeriodBadge :period="item.period" />
        <BaseChip v-if="item.joined" tone="success">참여 중</BaseChip>
        <BaseChip v-if="item.joined && goalReached(item.achieved, item.targetCount)" tone="notice">
          목표 달성
        </BaseChip>
      </div>
      <h2 class="font-heading text-body-lg font-medium">
        <RouterLink
          class="line-clamp-2 text-ink no-underline after:absolute after:inset-0 focus-visible:outline-none"
          :to="{ name: 'ChallengeDetail', params: { id: item.id } }"
        >
          {{ item.title }}
        </RouterLink>
      </h2>
      <ChallengeFacts
        :job-role-name="item.jobRoleName"
        :start-date="item.startDate"
        :end-date="item.endDate"
        :target-count="item.targetCount"
        :achieved="item.joined ? item.achieved : undefined"
      />
    </div>
  </article>
</template>
