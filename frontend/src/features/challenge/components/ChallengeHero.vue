<script setup lang="ts">
import { computed } from 'vue'
import { progressLabel, progressValueText } from '@/api/challengeStreak'
import { formatShortRange } from '@/utils/shortDate'
import BaseButton from '@/components/common/BaseButton.vue'
import BaseChip from '@/components/common/BaseChip.vue'
import BaseStatus from '@/components/common/BaseStatus.vue'
import ChallengeImage from '@/components/challenge/ChallengeImage.vue'
import { PERIOD_CHIPS } from '@/features/challenge/challengePeriod'
import type { ChallengeAction, ChallengeDetail, Progress } from '@/types/challenge'

// S-27 상세 위쪽: 이미지 칸(360×200) 옆에 "챌린지 · 직무" 줄, 제목, 설명, 기간·목표·참여 중 칩,
// 참여 중이면 달성도 막대("4 / 7", 목표를 채우면 "목표 달성 · 인증 8회"), 그리고 참여하기·참여 취소 버튼과 안내. 변경 요청이 진행 중이면(isBusy) 버튼을 잠근다.
interface Props {
  challenge: ChallengeDetail
  isJoined: boolean
  progress: Progress | null
  busyKey: ChallengeAction | ''
  isBusy: boolean
}

const { challenge, progress } = defineProps<Props>()
defineEmits<{ (e: 'join'): void; (e: 'leave'): void }>()

// 막대는 길이를 바꾸지 않고 가로로만 늘려(scaleX) 그린다. 레이아웃을 흔들지 않아 움직임이 부드럽다.
const barScale = computed(() => Math.max(0, Math.min(100, progress?.rate ?? 0)) / 100)
</script>

<template>
  <div class="flex flex-col gap-6 md:flex-row">
    <ChallengeImage
      size="hero"
      :src="challenge.imageUrl"
      :alt="`${challenge.title} 챌린지 이미지`"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-2">
      <h1 class="font-heading text-display wrap-anywhere text-ink">{{ challenge.title }}</h1>
      <p
        v-if="challenge.description"
        class="text-body-md text-prose whitespace-pre-line text-ink-soft"
      >
        {{ challenge.description }}
      </p>
      <div class="flex flex-wrap items-center gap-2">
        <BaseChip tone="neutral" shape="pill">
          {{ formatShortRange(challenge.startDate, challenge.endDate) }}
        </BaseChip>
        <BaseChip tone="neutral" shape="pill">목표 {{ challenge.targetCount }}회</BaseChip>
        <BaseStatus v-if="isJoined" mark="on">참여 중</BaseStatus>
        <BaseChip
          v-if="PERIOD_CHIPS[challenge.period]"
          :tone="PERIOD_CHIPS[challenge.period]?.tone"
          shape="pill"
        >
          {{ PERIOD_CHIPS[challenge.period]?.label }}
        </BaseChip>
      </div>

      <div v-if="isJoined && progress" class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between text-label">
          <span class="font-bold text-ink">달성도</span>
          <span class="font-bold text-primary-700">{{
            progressLabel(progress.achieved, progress.targetCount)
          }}</span>
        </div>
        <div
          class="h-2.5 overflow-hidden rounded-full bg-neutral-100"
          role="progressbar"
          aria-label="챌린지 달성도"
          aria-valuemin="0"
          :aria-valuemax="progress.targetCount"
          :aria-valuenow="Math.min(progress.achieved, progress.targetCount)"
          :aria-valuetext="progressValueText(progress.achieved, progress.targetCount)"
        >
          <div
            class="h-full w-full origin-left bg-primary-600 transition-transform duration-slow ease-out-soft"
            :style="{ transform: `scaleX(${barScale})` }"
          ></div>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-3 pt-1">
        <BaseButton
          v-if="!isJoined"
          :loading="busyKey === 'join'"
          loading-text="참여 중…"
          :disabled="isBusy || challenge.period === 'ENDED'"
          @click="$emit('join')"
        >
          참여하기
        </BaseButton>
        <BaseButton
          v-else
          variant="secondary"
          :loading="busyKey === 'leave'"
          loading-text="취소 중…"
          :disabled="isBusy"
          @click="$emit('leave')"
        >
          참여 취소
        </BaseButton>
        <p class="text-xs text-text-muted">
          <template v-if="isJoined"
            >취소해도 인증 기록은 남아 있다가 다시 참여하면 되살아나요.</template
          >
          <template v-else-if="challenge.period === 'ENDED'"
            >마감된 챌린지에는 참여할 수 없어요.</template
          >
          <template v-else-if="challenge.period === 'UPCOMING'"
            >시작 전에도 미리 참여할 수 있어요.</template
          >
          <template v-else>참여한 뒤에 체크아웃·실험을 인증할 수 있어요.</template>
        </p>
      </div>
    </div>
  </div>
</template>
