<script setup lang="ts">
import { computed } from 'vue'
import BaseCard from '@/components/common/BaseCard.vue'
import type { Progress } from '@/types/challenge'

// S-27 "달성도" 카드: 인증 건수 / 목표 건수 막대. 막대 길이는 서버가 준 rate(0~100)를 따른다.
interface Props {
  progress: Progress
}

const { progress } = defineProps<Props>()
const barWidth = computed(() => `${Math.max(0, Math.min(100, progress.rate))}%`)
</script>

<template>
  <BaseCard title="달성도">
    <div class="flex flex-col gap-2">
      <div
        class="h-3 overflow-hidden rounded-full bg-chip-neutral"
        role="progressbar"
        aria-label="챌린지 달성도"
        aria-valuemin="0"
        :aria-valuemax="progress.targetCount"
        :aria-valuenow="Math.min(progress.achieved, progress.targetCount)"
        :aria-valuetext="`인증 ${progress.achieved}건, 목표 ${progress.targetCount}건`"
      >
        <div
          class="h-full rounded-full bg-primary transition-all duration-300"
          :style="{ width: barWidth }"
        ></div>
      </div>
      <p class="text-body-sm">
        인증 <strong>{{ progress.achieved }}</strong
        >건 / 목표 {{ progress.targetCount }}건 ({{ progress.rate }}%)
      </p>
    </div>
  </BaseCard>
</template>
