<script setup lang="ts">
import BaseButton from '@/components/common/BaseButton.vue'
import BaseCard from '@/components/common/BaseCard.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseCountUp from '@/components/common/BaseCountUp.vue'
import { cn } from '@/utils/cn'
import type { HomeJobScore } from '../homeView'
import HomeCardHeader from './HomeCardHeader.vue'

// 홈 "내 직무 분석"(Figma 744 카드): 가까운 직무 3개의 막대와 퍼센트, 강점 작업 칩. 분석이 없으면 첫 기록 안내.
// 강점 작업은 서버에 아직 없는 값이라(백엔드 필요) 있을 때만 보인다.
interface Props {
  scores: HomeJobScore[]
  dateText: string
  strengthTags: string[]
}

defineProps<Props>()
// 막대 색은 1위부터 primary-600 · purple-300 · primary-400 이다(Figma).
const BAR_COLORS = ['bg-primary-600', 'bg-purple-300', 'bg-primary-400']
</script>

<template>
  <BaseCard radius="lg" gap="loose" class="flex-1 self-stretch" data-tour="home-analysis">
    <HomeCardHeader
      title="내 직무 분석"
      :description="dateText"
      link-label="분석 자세히 보기 →"
      :to="{ name: 'Analysis' }"
    />
    <ul v-if="scores.length" class="flex flex-col gap-4.5">
      <li v-for="(score, index) in scores" :key="score.id" class="flex items-center gap-4">
        <span class="w-32.5 shrink-0 text-sm text-ink">{{ score.name }}</span>
        <span class="h-2.5 min-w-0 flex-1 overflow-hidden rounded-sm bg-chip-idle">
          <span
            :class="cn('block h-full rounded-sm', BAR_COLORS[index])"
            :style="{ width: `${score.percent}%` }"
          />
        </span>
        <span class="w-10 text-right text-body-md font-bold text-ink"
          ><BaseCountUp :value="score.percent" />%</span
        >
      </li>
    </ul>
    <template v-else>
      <p class="text-label text-ink-soft">
        기록이 쌓이면 직무별로 해 본 정도와 다시 하고 싶은 정도를 보여 드려요.
      </p>
      <div>
        <BaseButton variant="secondary" :to="{ name: 'ExperienceNew' }"
          >첫 경험 기록하기</BaseButton
        >
      </div>
    </template>
    <div v-if="scores.length && strengthTags.length" class="flex flex-wrap items-center gap-2">
      <span class="text-label text-ink-soft">강점 작업</span>
      <BaseChip v-for="tag in strengthTags" :key="tag" shape="pill">{{ tag }}</BaseChip>
    </div>
  </BaseCard>
</template>
