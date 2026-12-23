<script setup lang="ts">
import { formatShortRange } from '@/utils/shortDate'
import { goalReached } from '@/api/challengeStreak'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import ChallengeImage from '@/components/challenge/ChallengeImage.vue'
import { PERIOD_CHIPS } from '@/features/challenge/challengePeriod'
import type { ChallengeSummary } from '@/types/challenge'
import { cn } from '@/utils/cn'

// S-26 챌린지 카드: 이미지 띠, 직무 칩(없으면 "전체")·참여 중·기간 칩, 제목, "12/01 - 12/21 · 목표 7회".
// 카드 어디를 눌러도 상세(S-27)로 간다(제목 링크의 after 가상 요소를 카드 전체로 넓힌다). 마감된 챌린지는 제목이 흐리다.
interface Props {
  item: ChallengeSummary
}

defineProps<Props>()
</script>

<template>
  <article
    class="relative min-w-0 overflow-hidden rounded-lg border border-line-card bg-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary-600"
  >
    <ChallengeImage :src="item.imageUrl" :alt="`${item.title} 챌린지 이미지`" />
    <div class="flex flex-col gap-2.5 px-5 py-4">
      <div class="flex flex-wrap items-center gap-1.5">
        <BaseChip tone="neutral" shape="pill">{{ item.jobRoleName || '전체' }}</BaseChip>
        <BaseStatus v-if="item.joined" mark="on">참여 중</BaseStatus>
        <BaseChip
          v-if="item.joined && goalReached(item.achieved, item.targetCount)"
          tone="notice"
          shape="pill"
        >
          목표 달성
        </BaseChip>
        <BaseChip
          v-if="PERIOD_CHIPS[item.period]"
          :tone="PERIOD_CHIPS[item.period]?.tone"
          shape="pill"
        >
          {{ PERIOD_CHIPS[item.period]?.label }}
        </BaseChip>
      </div>
      <h2 class="font-heading text-title-sm">
        <RouterLink
          :class="
            cn(
              'line-clamp-2 no-underline after:absolute after:inset-0 focus-visible:outline-none',
              item.period === 'ENDED' ? 'text-text-muted' : 'text-ink',
            )
          "
          :to="{ name: 'ChallengeDetail', params: { id: item.id } }"
        >
          {{ item.title }}
        </RouterLink>
      </h2>
      <p class="text-label text-ink-soft">
        {{ formatShortRange(item.startDate, item.endDate) }} · 목표 {{ item.targetCount }}회
        <template v-if="item.joined"> (지금 {{ item.achieved }}회)</template>
      </p>
    </div>
  </article>
</template>
